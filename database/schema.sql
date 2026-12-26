-- Convenience entry point for psql. The versioned migration is the source of truth.
\ir migrations/001_initial_schema.up.sql
\ir migrations/002_gym_radius_limits.up.sql
\ir migrations/003_workout_schedule_duration_limits.up.sql
\ir migrations/004_missed_workouts.up.sql
\ir migrations/005_accountability_invitations.up.sql
\ir migrations/006_notification_retries.up.sql
\ir migrations/007_user_settings.up.sql
\ir migrations/008_security_rate_limits.up.sql
\ir migrations/009_location_privacy.up.sql
\ir migrations/010_general_goals.up.sql
