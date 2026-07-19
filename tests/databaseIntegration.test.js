const { Pool } = require('pg');
const { insertUser, insertGym, insertSession } = require('./helpers/factories');

const databaseUrl = process.env.TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

describeDatabase('isolated PostgreSQL integration', () => {
  const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null;

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE notification_logs, location_samples, workout_sessions, workout_schedules, accountability_partners, gyms, users RESTART IDENTITY CASCADE',
    );
  });
  afterAll(async () => pool.end());

  test('persists a gym, weekly schedule, workout, and location evidence', async () => {
    const owner = await insertUser(pool);
    const gym = await insertGym(pool, owner.id);
    await pool.query(
      `INSERT INTO workout_schedules (user_id, weekday, required_minutes, is_active)
       VALUES ($1, 6, 30, true)`,
      [owner.id],
    );
    const session = await insertSession(pool, owner.id, gym.id);
    await pool.query(
      `INSERT INTO location_samples
       (workout_session_id, latitude, longitude, accuracy_meters,
        distance_from_gym_meters, is_within_geofence)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [session.id, 34.0522, -118.2437, 12, 0],
    );
    const result = await pool.query(
      `SELECT ws.status, ws.required_minutes, COUNT(ls.id)::integer AS samples
       FROM workout_sessions ws JOIN location_samples ls ON ls.workout_session_id = ws.id
       WHERE ws.user_id = $1 GROUP BY ws.id`,
      [owner.id],
    );
    expect(result.rows[0]).toMatchObject({ status: 'active', required_minutes: 30, samples: 1 });
  });

  test("database ownership constraints reject another user's gym", async () => {
    const owner = await insertUser(pool);
    const attacker = await insertUser(pool);
    const gym = await insertGym(pool, owner.id);
    await expect(insertSession(pool, attacker.id, gym.id)).rejects.toMatchObject({ code: '23503' });
  });

  test('prevents multiple active workouts for one user', async () => {
    const owner = await insertUser(pool);
    const gym = await insertGym(pool, owner.id);
    await insertSession(pool, owner.id, gym.id);
    await expect(insertSession(pool, owner.id, gym.id)).rejects.toMatchObject({ code: '23505' });
  });

  test('deduplicates completed-workout notification records', async () => {
    const owner = await insertUser(pool);
    const gym = await insertGym(pool, owner.id);
    const session = await insertSession(pool, owner.id, gym.id, {
      status: 'completed',
      verifiedSeconds: 1800,
      completedAt: new Date('2026-07-18T18:30:00Z'),
    });
    const query = `INSERT INTO notification_logs
      (user_id, workout_session_id, recipient_email, notification_type, status, sent_at)
      VALUES ($1, $2, $3, 'workout_completed', 'sent', CURRENT_TIMESTAMP)`;
    await pool.query(query, [owner.id, session.id, 'partner@example.test']);
    await expect(
      pool.query(query, [owner.id, session.id, 'partner@example.test']),
    ).rejects.toMatchObject({ code: '23505' });
  });

  test('account deletion cascades workout and precise location data', async () => {
    const owner = await insertUser(pool);
    const gym = await insertGym(pool, owner.id);
    const session = await insertSession(pool, owner.id, gym.id);
    await pool.query(
      `INSERT INTO location_samples
       (workout_session_id, latitude, longitude, accuracy_meters,
        distance_from_gym_meters, is_within_geofence)
       VALUES ($1, 34.0522, -118.2437, 10, 0, true)`,
      [session.id],
    );
    await pool.query('DELETE FROM users WHERE id = $1', [owner.id]);
    const sessions = await pool.query('SELECT id FROM workout_sessions WHERE user_id = $1', [
      owner.id,
    ]);
    const samples = await pool.query(
      'SELECT id FROM location_samples WHERE workout_session_id = $1',
      [session.id],
    );
    expect(sessions.rowCount).toBe(0);
    expect(samples.rowCount).toBe(0);
  });
});
