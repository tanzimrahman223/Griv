const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const migrations = [
  '001_initial_schema.up.sql',
  '002_gym_radius_limits.up.sql',
  '003_workout_schedule_duration_limits.up.sql',
  '004_missed_workouts.up.sql',
  '005_accountability_invitations.up.sql',
  '006_notification_retries.up.sql',
  '007_user_settings.up.sql',
  '008_security_rate_limits.up.sql',
  '009_location_privacy.up.sql',
  '010_general_goals.up.sql',
];

function testDatabaseUrl() {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) return null;
  const parsed = new URL(value);
  const databaseName = parsed.pathname.replace(/^\//, '').toLowerCase();
  if (!databaseName.includes('test')) {
    throw new Error('TEST_DATABASE_URL must name a database containing "test".');
  }
  if (process.env.PRODUCTION_DATABASE_URL && value === process.env.PRODUCTION_DATABASE_URL) {
    throw new Error('The test and production database URLs must be different.');
  }
  return value;
}

function sql(name) {
  return fs.readFileSync(path.join(__dirname, '../../database/migrations', name), 'utf8');
}

async function rebuild() {
  const url = testDatabaseUrl();
  if (!url) return;
  const pool = new Pool({ connectionString: url });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    for (const migration of migrations) await pool.query(sql(migration));
  } finally {
    await pool.end();
  }
}

async function teardown() {
  const url = testDatabaseUrl();
  if (!url) return;
  const pool = new Pool({ connectionString: url });
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  } finally {
    await pool.end();
  }
}

module.exports = { migrations, testDatabaseUrl, rebuild, teardown };
