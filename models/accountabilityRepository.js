const pool = require('../config/database');

async function findByUserId(userId) {
  const result = await pool.query(
    `SELECT id, user_id, name, email, invitation_status, invitation_expires_at, created_at, updated_at
     FROM accountability_partners WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] || null;
}

async function save(userId, partner, tokenDigest, expiresAt) {
  const result = await pool.query(
    `INSERT INTO accountability_partners
       (user_id, name, email, invitation_token, invitation_status, invitation_expires_at)
     VALUES ($1, $2, $3, $4, 'pending', $5)
     ON CONFLICT (user_id) DO UPDATE SET
       name = EXCLUDED.name, email = EXCLUDED.email,
       invitation_token = EXCLUDED.invitation_token, invitation_status = 'pending',
       invitation_expires_at = EXCLUDED.invitation_expires_at
     RETURNING id, user_id, name, email, invitation_status, invitation_expires_at`,
    [userId, partner.name, partner.email, tokenDigest, expiresAt],
  );
  return result.rows[0];
}

async function refreshInvitation(userId, tokenDigest, expiresAt) {
  const result = await pool.query(
    `UPDATE accountability_partners SET invitation_token = $2, invitation_status = 'pending',
       invitation_expires_at = $3 WHERE user_id = $1
     RETURNING id, user_id, name, email, invitation_status, invitation_expires_at`,
    [userId, tokenDigest, expiresAt],
  );
  return result.rows[0] || null;
}

async function findByTokenDigest(tokenDigest) {
  const result = await pool.query(
    `SELECT ap.id, ap.user_id, ap.name, ap.email, ap.invitation_status,
            ap.invitation_expires_at, u.first_name AS owner_first_name, u.email AS owner_email
     FROM accountability_partners ap JOIN users u ON u.id = ap.user_id
     WHERE ap.invitation_token = $1`,
    [tokenDigest],
  );
  return result.rows[0] || null;
}

async function respond(id, status) {
  const result = await pool.query(
    `UPDATE accountability_partners SET invitation_status = $2
     WHERE id = $1 AND invitation_status = 'pending' AND invitation_expires_at > CURRENT_TIMESTAMP
     RETURNING id, user_id, name, email, invitation_status`,
    [id, status],
  );
  return result.rows[0] || null;
}

async function remove(userId) {
  const result = await pool.query('DELETE FROM accountability_partners WHERE user_id = $1', [
    userId,
  ]);
  return result.rowCount > 0;
}

async function countRecentInvitations(userId, minutes) {
  const result = await pool.query(
    `SELECT COUNT(*)::integer AS count FROM notification_logs
     WHERE user_id = $1 AND notification_type = 'partner_invitation'
       AND created_at >= CURRENT_TIMESTAMP - ($2::integer * INTERVAL '1 minute')`,
    [userId, minutes],
  );
  return result.rows[0].count;
}

async function createNotificationLog({ userId, workoutSessionId = null, recipient, type }) {
  const result = await pool.query(
    `INSERT INTO notification_logs
       (user_id, workout_session_id, recipient_email, notification_type, status)
     VALUES ($1, $2, $3, $4, 'pending')
     ON CONFLICT (workout_session_id, notification_type)
       WHERE workout_session_id IS NOT NULL
         AND notification_type IN ('workout_completed', 'workout_missed')
     DO UPDATE SET status = 'pending', error_message = NULL, sent_at = NULL
       , failure_type = NULL, next_retry_at = NULL,
       attempt_count = notification_logs.attempt_count + 1
       WHERE notification_logs.status = 'failed'
         AND notification_logs.failure_type = 'temporary'
         AND notification_logs.next_retry_at <= CURRENT_TIMESTAMP
         AND notification_logs.attempt_count < 5
     RETURNING id`,
    [userId, workoutSessionId, recipient, type],
  );
  return result.rows[0]?.id || null;
}

async function finishNotificationLog(
  id,
  { status, providerMessageId = null, errorMessage = null, failureType = null },
) {
  await pool.query(
    `UPDATE notification_logs SET status = $2::varchar, provider_message_id = $3,
       error_message = $4, failure_type = $5::varchar,
       sent_at = CASE WHEN $2::varchar = 'sent' THEN CURRENT_TIMESTAMP ELSE NULL END,
       next_retry_at = CASE WHEN $2::varchar = 'failed' AND $5::varchar = 'temporary'
         THEN CURRENT_TIMESTAMP + (INTERVAL '5 minutes' * power(2, attempt_count - 1))
         ELSE NULL END
     WHERE id = $1`,
    [id, status, providerMessageId, errorMessage, failureType],
  );
}

module.exports = {
  findByUserId,
  save,
  refreshInvitation,
  findByTokenDigest,
  respond,
  remove,
  countRecentInvitations,
  createNotificationLog,
  finishNotificationLog,
};
