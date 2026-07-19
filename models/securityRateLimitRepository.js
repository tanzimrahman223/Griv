const pool = require('../config/database');

async function consume(keyHash, windowSeconds) {
  const result = await pool.query(
    `WITH cleanup AS (
       DELETE FROM security_rate_limits
       WHERE reset_at < CURRENT_TIMESTAMP - INTERVAL '1 day'
     )
     INSERT INTO security_rate_limits (key_hash, attempt_count, reset_at)
     VALUES ($1, 1, CURRENT_TIMESTAMP + ($2::integer * INTERVAL '1 second'))
     ON CONFLICT (key_hash) DO UPDATE SET
       attempt_count = CASE
         WHEN security_rate_limits.reset_at <= CURRENT_TIMESTAMP THEN 1
         ELSE security_rate_limits.attempt_count + 1
       END,
       reset_at = CASE
         WHEN security_rate_limits.reset_at <= CURRENT_TIMESTAMP
           THEN CURRENT_TIMESTAMP + ($2::integer * INTERVAL '1 second')
         ELSE security_rate_limits.reset_at
       END,
       updated_at = CURRENT_TIMESTAMP
     RETURNING attempt_count, reset_at`,
    [keyHash, windowSeconds],
  );
  return result.rows[0];
}

async function clear(keyHash) {
  await pool.query('DELETE FROM security_rate_limits WHERE key_hash = $1', [keyHash]);
}

module.exports = { consume, clear };
