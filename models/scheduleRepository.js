const pool = require('../config/database');

async function findByUserId(userId) {
  const result = await pool.query(
    `SELECT weekday, required_minutes, is_active
     FROM workout_schedules WHERE user_id = $1 ORDER BY weekday`,
    [userId],
  );
  return result.rows;
}

async function replaceForUser(userId, schedule) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const day of schedule) {
      await client.query(
        `INSERT INTO workout_schedules (user_id, weekday, required_minutes, is_active)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, weekday)
         DO UPDATE SET required_minutes = EXCLUDED.required_minutes,
                       is_active = EXCLUDED.is_active,
                       updated_at = CURRENT_TIMESTAMP`,
        [userId, day.weekday, day.requiredMinutes, day.isActive],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { findByUserId, replaceForUser };
