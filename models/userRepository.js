const pool = require('../config/database');

async function createUser({ firstName, lastName, email, passwordHash, timezone = 'UTC' }) {
  const query = `
    INSERT INTO users (first_name, last_name, email, password_hash, timezone)
    VALUES ($1, $2, lower($3), $4, $5)
    RETURNING id, first_name, last_name, email, timezone, created_at, updated_at
  `;
  const values = [firstName.trim(), lastName.trim(), email.trim(), passwordHash, timezone];
  const result = await pool.query(query, values);
  return result.rows[0];
}

async function findUserByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE email = lower($1)', [email.trim()]);
  return result.rows[0] || null;
}

async function findUserById(id) {
  const result = await pool.query(
    `SELECT id, first_name, last_name, email, timezone,
            completion_emails_enabled, missed_emails_enabled, location_sample_retention_days,
            created_at, updated_at
     FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
}

async function findUserWithPasswordById(id) {
  const result = await pool.query(
    `SELECT id, first_name, last_name, email, password_hash, timezone,
            completion_emails_enabled, missed_emails_enabled
     FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
}

async function updateProfile(userId, { firstName, lastName, timezone }) {
  const result = await pool.query(
    `UPDATE users SET first_name = $2, last_name = $3, timezone = $4
     WHERE id = $1
     RETURNING id, first_name, last_name, email, timezone,
               completion_emails_enabled, missed_emails_enabled`,
    [userId, firstName.trim(), lastName.trim(), timezone],
  );
  return result.rows[0] || null;
}

async function updatePassword(userId, passwordHash) {
  const result = await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
    userId,
    passwordHash,
  ]);
  return result.rowCount > 0;
}

async function updateNotificationPreferences(userId, completionEnabled, missedEnabled) {
  const result = await pool.query(
    `UPDATE users SET completion_emails_enabled = $2, missed_emails_enabled = $3
     WHERE id = $1
     RETURNING completion_emails_enabled, missed_emails_enabled`,
    [userId, completionEnabled, missedEnabled],
  );
  return result.rows[0] || null;
}

async function updateLocationRetention(userId, retentionDays) {
  const result = await pool.query(
    `UPDATE users SET location_sample_retention_days = $2 WHERE id = $1
     RETURNING location_sample_retention_days`,
    [userId, retentionDays],
  );
  return result.rows[0] || null;
}

async function deleteAccount(userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    await client.query(
      `DELETE FROM user_sessions
       WHERE sess -> 'passport' ->> 'user' = $1`,
      [String(userId)],
    );
    const result = await client.query('DELETE FROM users WHERE id = $1', [userId]);
    await client.query('COMMIT');
    return result.rowCount > 0;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordById,
  updateProfile,
  updatePassword,
  updateNotificationPreferences,
  updateLocationRetention,
  deleteAccount,
};
