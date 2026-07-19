BEGIN;
ALTER TABLE workout_sessions ALTER COLUMN gym_id DROP NOT NULL;
CREATE UNIQUE INDEX workout_sessions_one_missed_per_user_date_idx
  ON workout_sessions (user_id, scheduled_date) WHERE status = 'missed';
COMMIT;
