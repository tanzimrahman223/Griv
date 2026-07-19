const pool = require('../config/database');

async function findPage(userId, statuses, limit, offset) {
  const result = await pool.query(
    `SELECT ws.id, ws.scheduled_date, ws.required_minutes, ws.verified_seconds,
            ws.status, ws.started_at, ws.completed_at, g.name AS gym_name
     FROM workout_sessions ws LEFT JOIN gyms g ON g.id = ws.gym_id
     WHERE ws.user_id = $1 AND (cardinality($2::text[]) = 0 OR ws.status = ANY($2::text[]))
     ORDER BY ws.scheduled_date DESC, ws.created_at DESC LIMIT $3 OFFSET $4`,
    [userId, statuses, limit, offset],
  );
  return result.rows;
}

async function count(userId, statuses) {
  const result = await pool.query(
    `SELECT COUNT(*)::integer AS count FROM workout_sessions
     WHERE user_id = $1 AND (cardinality($2::text[]) = 0 OR status = ANY($2::text[]))`,
    [userId, statuses],
  );
  return result.rows[0].count;
}

async function findAllSessions(userId) {
  const result = await pool.query(
    'SELECT scheduled_date, status, verified_seconds FROM workout_sessions WHERE user_id = $1 ORDER BY scheduled_date',
    [userId],
  );
  return result.rows;
}

async function findSchedules(userId) {
  const result = await pool.query(
    'SELECT weekday, required_minutes, is_active, created_at FROM workout_schedules WHERE user_id = $1 ORDER BY weekday',
    [userId],
  );
  return result.rows;
}

module.exports = { findPage, count, findAllSessions, findSchedules };
