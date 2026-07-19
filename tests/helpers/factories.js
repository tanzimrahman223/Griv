let sequence = 0;

function user(overrides = {}) {
  sequence += 1;
  return {
    firstName: 'Test',
    lastName: `Athlete${sequence}`,
    email: `athlete-${sequence}@example.test`,
    passwordHash: '$2b$12$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnop',
    timezone: 'UTC',
    ...overrides,
  };
}

async function insertUser(pool, overrides = {}) {
  const value = user(overrides);
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, email, password_hash, timezone)
     VALUES ($1, $2, lower($3), $4, $5) RETURNING *`,
    [value.firstName, value.lastName, value.email, value.passwordHash, value.timezone],
  );
  return result.rows[0];
}

async function insertGym(pool, userId, overrides = {}) {
  const value = {
    name: 'Test Gym',
    address: '100 Training Way',
    latitude: 34.0522,
    longitude: -118.2437,
    radius: 150,
    ...overrides,
  };
  const result = await pool.query(
    `INSERT INTO gyms (user_id, name, address, latitude, longitude, verification_radius_meters)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userId, value.name, value.address, value.latitude, value.longitude, value.radius],
  );
  return result.rows[0];
}

async function insertSession(pool, userId, gymId, overrides = {}) {
  const value = {
    scheduledDate: '2026-07-18',
    requiredMinutes: 30,
    verifiedSeconds: 0,
    status: 'active',
    startedAt: new Date('2026-07-18T18:00:00Z'),
    completedAt: null,
    ...overrides,
  };
  const result = await pool.query(
    `INSERT INTO workout_sessions
       (user_id, gym_id, scheduled_date, required_minutes, verified_seconds, status, started_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      userId,
      gymId,
      value.scheduledDate,
      value.requiredMinutes,
      value.verifiedSeconds,
      value.status,
      value.startedAt,
      value.completedAt,
    ],
  );
  return result.rows[0];
}

module.exports = { user, insertUser, insertGym, insertSession };
