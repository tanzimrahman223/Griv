const pool = require('../config/database');

async function withSessionLock(sessionId, userId, callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const session = await findSession(sessionId, userId, client, true);
    if (!session) {
      const error = new Error('Workout session not found.');
      error.code = 'SESSION_NOT_FOUND';
      throw error;
    }
    const result = await callback(client, session);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function findSession(sessionId, userId, connection = pool, lock = false) {
  const result = await connection.query(
    `SELECT workout_sessions.id, workout_sessions.user_id, workout_sessions.gym_id,
            workout_sessions.scheduled_date, workout_sessions.started_at,
            workout_sessions.completed_at, workout_sessions.required_minutes,
            workout_sessions.verified_seconds, workout_sessions.status,
            gyms.name AS gym_name, gyms.address AS gym_address,
            gyms.latitude AS gym_latitude, gyms.longitude AS gym_longitude,
            gyms.verification_radius_meters
     FROM workout_sessions
     JOIN gyms ON gyms.id = workout_sessions.gym_id
     WHERE workout_sessions.id = $1 AND workout_sessions.user_id = $2
     ${lock ? 'FOR UPDATE OF workout_sessions' : ''}`,
    [sessionId, userId],
  );
  return result.rows[0] || null;
}

async function findLastSample(sessionId, connection = pool) {
  const result = await connection.query(
    `SELECT recorded_at, is_within_geofence, accuracy_meters
     FROM location_samples WHERE workout_session_id = $1
     ORDER BY recorded_at DESC, id DESC LIMIT 1`,
    [sessionId],
  );
  return result.rows[0] || null;
}

async function insertSample(data, connection) {
  const result = await connection.query(
    `INSERT INTO location_samples
      (workout_session_id, latitude, longitude, accuracy_meters,
       distance_from_gym_meters, recorded_at, is_within_geofence)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, recorded_at, is_within_geofence`,
    [
      data.sessionId,
      data.latitude,
      data.longitude,
      data.accuracy,
      data.distance,
      data.recordedAt,
      data.isWithinGeofence,
    ],
  );
  return result.rows[0];
}

async function addVerifiedSeconds(sessionId, seconds, recordedAt, finalPosition, connection) {
  const result = await connection.query(
    `UPDATE workout_sessions
     SET verified_seconds = LEAST(required_minutes * 60, verified_seconds + $2),
         status = CASE
           WHEN verified_seconds + $2 >= required_minutes * 60 THEN 'completed'
           ELSE status
         END,
         completed_at = CASE
           WHEN verified_seconds + $2 >= required_minutes * 60 THEN $3
           ELSE completed_at
         END,
         ending_latitude = CASE
           WHEN verified_seconds + $2 >= required_minutes * 60 THEN $4
           ELSE ending_latitude
         END,
         ending_longitude = CASE
           WHEN verified_seconds + $2 >= required_minutes * 60 THEN $5
           ELSE ending_longitude
         END
     WHERE id = $1 AND status = 'active'
     RETURNING id, required_minutes, verified_seconds, status, completed_at`,
    [sessionId, seconds, recordedAt, finalPosition.latitude, finalPosition.longitude],
  );
  return result.rows[0] || null;
}

async function completeSession(sessionId, completedAt, connection) {
  const result = await connection.query(
    `UPDATE workout_sessions
     SET status = 'completed', completed_at = $2
     WHERE id = $1 AND status = 'active'
       AND verified_seconds >= required_minutes * 60
     RETURNING id, required_minutes, verified_seconds, status, completed_at`,
    [sessionId, completedAt],
  );
  return result.rows[0] || null;
}

async function abandon(sessionId, userId) {
  const result = await pool.query(
    `UPDATE workout_sessions SET status = 'abandoned', updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND user_id = $2 AND status = 'active'
     RETURNING id, status`,
    [sessionId, userId],
  );
  return result.rows[0] || null;
}

module.exports = {
  withSessionLock,
  findSession,
  findLastSample,
  insertSample,
  addVerifiedSeconds,
  completeSession,
  abandon,
};
