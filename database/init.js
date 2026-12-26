require('dotenv').config();
const pool = require('../config/database');
const runSqlFile = require('./runSqlFile');

async function initialize() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  await runSqlFile('migrations/001_initial_schema.up.sql');
  await runSqlFile('migrations/002_gym_radius_limits.up.sql');
  await runSqlFile('migrations/003_workout_schedule_duration_limits.up.sql');
  await runSqlFile('migrations/004_missed_workouts.up.sql');
  await runSqlFile('migrations/005_accountability_invitations.up.sql');
  await runSqlFile('migrations/006_notification_retries.up.sql');
  await runSqlFile('migrations/007_user_settings.up.sql');
  await runSqlFile('migrations/008_security_rate_limits.up.sql');
  await runSqlFile('migrations/009_location_privacy.up.sql');
  await runSqlFile('migrations/010_general_goals.up.sql');
  console.warn('Griv database schema initialized.');
}

initialize()
  .catch((error) => {
    console.error('Database initialization failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
