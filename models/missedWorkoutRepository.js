const pool = require('../config/database');

async function listUsers() {
  const result = await pool.query(
    `SELECT id, first_name, email, timezone,
            completion_emails_enabled, missed_emails_enabled
     FROM users ORDER BY id`,
  );
  return result.rows;
}

async function markForUser(userId, startDate, endDate, obligations) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [userId]);
    const existing = await client.query(
      `SELECT scheduled_date, status FROM workout_sessions
       WHERE user_id = $1 AND scheduled_date BETWEEN $2 AND $3
         AND status IN ('completed', 'missed')`,
      [userId, startDate, endDate],
    );
    const resolved = new Set(existing.rows.map((row) => String(row.scheduled_date).slice(0, 10)));
    let inserted = 0;
    for (const obligation of obligations) {
      if (resolved.has(obligation.date)) continue;
      const result = await client.query(
        `INSERT INTO workout_sessions
           (user_id, gym_id, scheduled_date, required_minutes, verified_seconds, status)
         VALUES ($1, (SELECT id FROM gyms WHERE user_id = $1), $2, $3, 0, 'missed')
         ON CONFLICT (user_id, scheduled_date) WHERE status = 'missed' DO NOTHING`,
        [userId, obligation.date, obligation.requiredMinutes],
      );
      inserted += result.rowCount;
    }
    await client.query('COMMIT');
    return inserted;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function findSchedules(userId) {
  const result = await pool.query(
    `SELECT weekday, required_minutes, is_active, created_at
     FROM workout_schedules WHERE user_id = $1`,
    [userId],
  );
  return result.rows;
}

async function findDeliverableMissed(userId) {
  const result = await pool.query(
    `SELECT ws.id, ws.scheduled_date, ws.verified_seconds
     FROM workout_sessions ws
     LEFT JOIN notification_logs nl ON nl.workout_session_id = ws.id
       AND nl.notification_type = 'workout_missed'
     WHERE ws.user_id = $1 AND ws.status = 'missed'
       AND (nl.id IS NULL OR (
         nl.status = 'failed' AND nl.failure_type = 'temporary'
         AND nl.next_retry_at <= CURRENT_TIMESTAMP AND nl.attempt_count < 5
       ))
     ORDER BY ws.scheduled_date`,
    [userId],
  );
  return result.rows;
}

module.exports = { listUsers, markForUser, findSchedules, findDeliverableMissed };
