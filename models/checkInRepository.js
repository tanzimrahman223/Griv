const pool = require('../config/database');

async function withUserLock(userId, callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [userId]);
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function findGym(userId, connection = pool) {
  const result = await connection.query(
    `SELECT id, user_id, name, address, latitude, longitude, verification_radius_meters
     FROM gyms WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] || null;
}

async function findSchedules(userId, connection = pool) {
  const result = await connection.query(
    `SELECT weekday, required_minutes, is_active
     FROM workout_schedules WHERE user_id = $1`,
    [userId],
  );
  return result.rows;
}

async function findCompletedSession(userId, scheduledDate, connection = pool) {
  const result = await connection.query(
    `SELECT id FROM workout_sessions
     WHERE user_id = $1 AND scheduled_date = $2 AND status = 'completed'
     LIMIT 1`,
    [userId, scheduledDate],
  );
  return result.rows[0] || null;
}

async function findActiveSession(userId, connection = pool) {
  const result = await connection.query(
    `SELECT id, scheduled_date FROM workout_sessions
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1`,
    [userId],
  );
  return result.rows[0] || null;
}

async function createSession(data, connection) {
  const result = await connection.query(
    `INSERT INTO workout_sessions
      (user_id, gym_id, scheduled_date, started_at, required_minutes,
       verified_seconds, status, starting_latitude, starting_longitude)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4, 0, 'active', $5, $6)
     RETURNING id, scheduled_date, started_at, required_minutes, status`,
    [
      data.userId,
      data.gymId,
      data.scheduledDate,
      data.requiredMinutes,
      data.latitude,
      data.longitude,
    ],
  );
  return result.rows[0];
}

async function createLocationSample(data, connection) {
  await connection.query(
    `INSERT INTO location_samples
      (workout_session_id, latitude, longitude, accuracy_meters,
       distance_from_gym_meters, is_within_geofence)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      data.sessionId,
      data.latitude,
      data.longitude,
      data.accuracy,
      data.distance,
      data.isWithinGeofence,
    ],
  );
}

module.exports = {
  withUserLock,
  findGym,
  findSchedules,
  findCompletedSession,
  findActiveSession,
  createSession,
  createLocationSample,
};
