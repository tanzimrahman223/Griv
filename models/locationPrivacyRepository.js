const pool = require('../config/database');

async function findSessions(userId) {
  const result = await pool.query(
    `SELECT ws.id, ws.scheduled_date, ws.status, g.name AS gym_name,
            COUNT(ls.id)::integer AS sample_count
     FROM workout_sessions ws
     LEFT JOIN gyms g ON g.id = ws.gym_id
     LEFT JOIN location_samples ls ON ls.workout_session_id = ws.id
     WHERE ws.user_id = $1
     GROUP BY ws.id, g.name
     HAVING COUNT(ls.id) > 0
     ORDER BY ws.scheduled_date DESC, ws.id DESC`,
    [userId],
  );
  return result.rows;
}

async function findSession(userId, sessionId) {
  const session = await pool.query(
    `SELECT ws.id, ws.scheduled_date, ws.status, g.name AS gym_name
     FROM workout_sessions ws LEFT JOIN gyms g ON g.id = ws.gym_id
     WHERE ws.id = $1 AND ws.user_id = $2`,
    [sessionId, userId],
  );
  if (!session.rows[0]) return null;
  const samples = await pool.query(
    `SELECT id, latitude, longitude, accuracy_meters, distance_from_gym_meters,
            recorded_at, is_within_geofence
     FROM location_samples WHERE workout_session_id = $1 ORDER BY recorded_at`,
    [sessionId],
  );
  return { ...session.rows[0], samples: samples.rows };
}

async function deleteSample(userId, sessionId, sampleId) {
  const result = await pool.query(
    `WITH deleted AS (
       DELETE FROM location_samples ls USING workout_sessions owner
       WHERE ls.id = $1 AND ls.workout_session_id = $2
         AND owner.id = ls.workout_session_id AND owner.user_id = $3
         AND owner.status <> 'active'
       RETURNING ls.id, ls.latitude, ls.longitude
     ), scrubbed AS (
       UPDATE workout_sessions ws SET
         starting_latitude = CASE WHEN ws.starting_latitude = deleted.latitude AND ws.starting_longitude = deleted.longitude THEN NULL ELSE ws.starting_latitude END,
         starting_longitude = CASE WHEN ws.starting_latitude = deleted.latitude AND ws.starting_longitude = deleted.longitude THEN NULL ELSE ws.starting_longitude END,
         ending_latitude = CASE WHEN ws.ending_latitude = deleted.latitude AND ws.ending_longitude = deleted.longitude THEN NULL ELSE ws.ending_latitude END,
         ending_longitude = CASE WHEN ws.ending_latitude = deleted.latitude AND ws.ending_longitude = deleted.longitude THEN NULL ELSE ws.ending_longitude END
       FROM deleted WHERE ws.id = $2 RETURNING ws.id
     ) SELECT id FROM deleted`,
    [sampleId, sessionId, userId],
  );
  return result.rowCount > 0;
}

async function cleanupExpired() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const deleted = await client.query(
      `DELETE FROM location_samples ls USING workout_sessions ws, users u
       WHERE ls.workout_session_id = ws.id AND ws.user_id = u.id
         AND ls.recorded_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day')`,
    );
    const scrubbed = await client.query(
      `UPDATE workout_sessions ws SET
         starting_latitude = CASE WHEN ws.started_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day') THEN NULL ELSE starting_latitude END,
         starting_longitude = CASE WHEN ws.started_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day') THEN NULL ELSE starting_longitude END,
         ending_latitude = CASE WHEN ws.completed_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day') THEN NULL ELSE ending_latitude END,
         ending_longitude = CASE WHEN ws.completed_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day') THEN NULL ELSE ending_longitude END
       FROM users u WHERE ws.user_id = u.id AND
         ((ws.started_at IS NOT NULL AND ws.started_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day')) OR
          (ws.completed_at IS NOT NULL AND ws.completed_at < CURRENT_TIMESTAMP - (u.location_sample_retention_days * INTERVAL '1 day')))`,
    );
    await client.query('COMMIT');
    return { deletedSamples: deleted.rowCount, scrubbedSessions: scrubbed.rowCount };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { findSessions, findSession, deleteSample, cleanupExpired };
