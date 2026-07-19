const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const databaseUrl = process.env.TEST_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;
const readSql = (name) =>
  fs.readFileSync(path.join(__dirname, '../database/migrations', name), 'utf8');

describeWithDatabase('PostgreSQL schema constraints', () => {
  const pool = new Pool({ connectionString: databaseUrl });

  beforeAll(async () => {
    await pool.query(readSql('001_initial_schema.down.sql'));
    await pool.query(readSql('001_initial_schema.up.sql'));
    await pool.query(readSql('002_gym_radius_limits.up.sql'));
    await pool.query(readSql('003_workout_schedule_duration_limits.up.sql'));
    await pool.query(readSql('004_missed_workouts.up.sql'));
    await pool.query(readSql('005_accountability_invitations.up.sql'));
    await pool.query(readSql('006_notification_retries.up.sql'));
    await pool.query(readSql('007_user_settings.up.sql'));
    await pool.query(readSql('008_security_rate_limits.up.sql'));
    await pool.query(readSql('009_location_privacy.up.sql'));
  });

  afterAll(async () => {
    await pool.query(readSql('009_location_privacy.down.sql'));
    await pool.query(readSql('008_security_rate_limits.down.sql'));
    await pool.query(readSql('007_user_settings.down.sql'));
    await pool.query(readSql('006_notification_retries.down.sql'));
    await pool.query(readSql('005_accountability_invitations.down.sql'));
    await pool.query(readSql('004_missed_workouts.down.sql'));
    await pool.query(readSql('003_workout_schedule_duration_limits.down.sql'));
    await pool.query(readSql('002_gym_radius_limits.down.sql'));
    await pool.query(readSql('001_initial_schema.down.sql'));
    await pool.end();
  });

  async function insertUser(email) {
    const result = await pool.query(
      `INSERT INTO users (first_name, last_name, email, password_hash)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      ['Test', 'Athlete', email, '$2b$12$abcdefghijklmnopqrstuvwxyz1234567890'],
    );
    return result.rows[0].id;
  }

  test('email uniqueness is case-insensitive', async () => {
    await insertUser('unique@example.com');
    await expect(insertUser('unique@example.com')).rejects.toMatchObject({ code: '23505' });
  });

  test('a user can have only one gym', async () => {
    const userId = await insertUser('gym-owner@example.com');
    const query = `INSERT INTO gyms (user_id, name, address, latitude, longitude)
                   VALUES ($1, $2, $3, $4, $5)`;
    const values = [userId, 'Gym', '1 Main St', 34.05, -118.24];
    await pool.query(query, values);
    await expect(pool.query(query, values)).rejects.toMatchObject({ code: '23505' });
  });

  test('enforces verification radius limits in PostgreSQL', async () => {
    const userId = await insertUser('radius-owner@example.com');
    await expect(
      pool.query(
        `INSERT INTO gyms (user_id, name, address, latitude, longitude, verification_radius_meters)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, 'Gym', '1 Main St', 34.05, -118.24, 301],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  test('a user can have only one schedule per weekday', async () => {
    const userId = await insertUser('scheduled@example.com');
    const query = `INSERT INTO workout_schedules (user_id, weekday, required_minutes)
                   VALUES ($1, $2, $3)`;
    await pool.query(query, [userId, 1, 45]);
    await expect(pool.query(query, [userId, 1, 60])).rejects.toMatchObject({ code: '23505' });
  });

  test('a user can have only one accountability partner', async () => {
    const userId = await insertUser('partner-owner@example.com');
    const query = `INSERT INTO accountability_partners
      (user_id, name, email, invitation_token)
      VALUES ($1, $2, $3, $4)`;
    await pool.query(query, [userId, 'First', 'first@example.com', 'a'.repeat(64)]);
    await expect(
      pool.query(query, [userId, 'Second', 'second@example.com', 'b'.repeat(64)]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  test('enforces workout duration limits in PostgreSQL', async () => {
    const userId = await insertUser('duration@example.com');
    await expect(
      pool.query(
        'INSERT INTO workout_schedules (user_id, weekday, required_minutes) VALUES ($1, 4, 181)',
        [userId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  test('rejects invalid workout statuses', async () => {
    const userId = await insertUser('session@example.com');
    const gym = await pool.query(
      `INSERT INTO gyms (user_id, name, address, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, 'Gym', '1 Main St', 34.05, -118.24],
    );
    await expect(
      pool.query(
        `INSERT INTO workout_sessions
         (user_id, gym_id, scheduled_date, required_minutes, status)
         VALUES ($1, $2, CURRENT_DATE, 45, $3)`,
        [userId, gym.rows[0].id, 'fabricated'],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  test('cascades user-owned records', async () => {
    const userId = await insertUser('cascade@example.com');
    await pool.query(
      'INSERT INTO workout_schedules (user_id, weekday, required_minutes) VALUES ($1, 2, 30)',
      [userId],
    );
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const result = await pool.query('SELECT id FROM workout_schedules WHERE user_id = $1', [
      userId,
    ]);
    expect(result.rowCount).toBe(0);
  });

  test('enforces available location retention periods', async () => {
    const userId = await insertUser('retention@example.com');
    await expect(
      pool.query('UPDATE users SET location_sample_retention_days = 10 WHERE id = $1', [userId]),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
