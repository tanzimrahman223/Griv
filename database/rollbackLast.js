require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const logger = require('../utils/logger');

async function rollbackLast() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [73918421]);
    const result = await client.query(
      'SELECT version FROM schema_migrations ORDER BY applied_at DESC, version DESC LIMIT 1',
    );
    const version = result.rows[0]?.version;
    if (!version) return;
    const downFile = version.replace('.up.sql', '.down.sql');
    await client.query(fs.readFileSync(path.join(__dirname, 'migrations', downFile), 'utf8'));
    await client.query('DELETE FROM schema_migrations WHERE version = $1', [version]);
    logger.warn('database_migration_rolled_back', { version });
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [73918421]).catch(() => {});
    client.release();
  }
}

rollbackLast()
  .catch((error) => {
    logger.error('database_rollback_failed', { code: error.code || 'ROLLBACK_ERROR' });
    process.exitCode = 1;
  })
  .finally(() => pool.end());
