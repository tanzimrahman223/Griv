require('dotenv').config();
const pool = require('../config/database');
const runSqlFile = require('./runSqlFile');

async function rollback() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  await runSqlFile('migrations/010_general_goals.down.sql');
  await runSqlFile('migrations/009_location_privacy.down.sql');
  await runSqlFile('migrations/008_security_rate_limits.down.sql');
  await runSqlFile('migrations/007_user_settings.down.sql');
  await runSqlFile('migrations/006_notification_retries.down.sql');
  await runSqlFile('migrations/005_accountability_invitations.down.sql');
  await runSqlFile('migrations/004_missed_workouts.down.sql');
  await runSqlFile('migrations/003_workout_schedule_duration_limits.down.sql');
  await runSqlFile('migrations/002_gym_radius_limits.down.sql');
  await runSqlFile('migrations/001_initial_schema.down.sql');
  console.warn('Griv initial schema rolled back.');
}

rollback()
  .catch((error) => {
    console.error('Database rollback failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
