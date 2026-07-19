const pool = require('../config/database');

async function findGym(userId) {
  const result = await pool.query(
    `SELECT id, name, address, verification_radius_meters
     FROM gyms WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] || null;
}

async function findSchedules(userId) {
  const result = await pool.query(
    `SELECT weekday, required_minutes, is_active, created_at
     FROM workout_schedules WHERE user_id = $1 ORDER BY weekday`,
    [userId],
  );
  return result.rows;
}

async function findSessionsBetween(userId, startDate, endDate) {
  const result = await pool.query(
    `SELECT id, gym_id, scheduled_date, started_at, completed_at,
            required_minutes, verified_seconds, status
     FROM workout_sessions
     WHERE user_id = $1 AND scheduled_date BETWEEN $2 AND $3
     ORDER BY scheduled_date DESC, created_at DESC`,
    [userId, startDate, endDate],
  );
  return result.rows;
}

async function findRecentSessions(userId, limit = 5) {
  const result = await pool.query(
    `SELECT workout_sessions.id, workout_sessions.scheduled_date,
            workout_sessions.required_minutes, workout_sessions.verified_seconds,
            workout_sessions.status, workout_sessions.started_at,
            workout_sessions.completed_at, gyms.name AS gym_name
     FROM workout_sessions
     LEFT JOIN gyms ON gyms.id = workout_sessions.gym_id
     WHERE workout_sessions.user_id = $1
     ORDER BY workout_sessions.scheduled_date DESC, workout_sessions.created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return result.rows;
}

async function findOutcomeSessions(userId) {
  const result = await pool.query(
    `SELECT scheduled_date, status, verified_seconds
     FROM workout_sessions WHERE user_id = $1 AND status IN ('completed', 'missed')
     ORDER BY scheduled_date`,
    [userId],
  );
  return result.rows;
}

module.exports = {
  findGym,
  findSchedules,
  findSessionsBetween,
  findRecentSessions,
  findOutcomeSessions,
};
