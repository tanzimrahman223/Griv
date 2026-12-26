require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const logger = require('../utils/logger');

const directory = path.join(__dirname, 'migrations');
const files = fs
  .readdirSync(directory)
  .filter((name) => name.endsWith('.up.sql'))
  .sort();

async function adoptInitializedSchema(client, applied, migrationFiles = files) {
  if (applied.size > 0) return;
  const existing = await client.query(
    `SELECT to_regclass('public.users') IS NOT NULL AS has_users,
            to_regclass('public.security_rate_limits') IS NOT NULL AS has_security,
            to_regclass('public.griv_goals') IS NOT NULL AS has_general_goals,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'users'
                AND column_name = 'location_sample_retention_days'
            ) AS has_latest`,
  );
  const state = existing.rows[0];
  if (!state.has_users) return;
  if (!state.has_security || !state.has_latest) {
    throw new Error(
      'Existing schema predates the migration ledger and is not current. Back it up and reconcile migrations before deployment.',
    );
  }
  for (const version of migrationFiles) {
    if (version.startsWith('010_') && !state.has_general_goals) continue;
    await client.query(
      'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING',
      [version],
    );
    applied.add(version);
  }
  logger.warn('database_migration_ledger_adopted', { versions: applied.size });
}

async function migrate() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [73918421]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    );
    const applied = await client.query('SELECT version FROM schema_migrations');
    const completed = new Set(applied.rows.map((row) => row.version));
    await adoptInitializedSchema(client, completed);
    for (const file of files) {
      if (completed.has(file)) continue;
      await client.query(fs.readFileSync(path.join(directory, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      logger.info('database_migration_applied', { version: file });
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [73918421]).catch(() => {});
    client.release();
  }
}

if (require.main === module) {
  migrate()
    .catch((error) => {
      logger.error('database_migration_failed', { code: error.code || 'MIGRATION_ERROR' });
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { migrate, adoptInitializedSchema };
