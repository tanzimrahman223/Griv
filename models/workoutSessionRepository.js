const pool = require('../config/database');

async function findSessionsForUser(userId, { limit = 25, offset = 0 } = {}) {
  const query = `
    SELECT * FROM workout_sessions
    WHERE user_id = $1
    ORDER BY scheduled_date DESC, created_at DESC
    LIMIT $2 OFFSET $3
  `;
  const result = await pool.query(query, [userId, limit, offset]);
  return result.rows;
}

async function findSessionForUser(sessionId, userId) {
  const result = await pool.query('SELECT * FROM workout_sessions WHERE id = $1 AND user_id = $2', [
    sessionId,
    userId,
  ]);
  return result.rows[0] || null;
}

module.exports = { findSessionsForUser, findSessionForUser };
