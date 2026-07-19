BEGIN;
DROP INDEX IF EXISTS workout_sessions_one_missed_per_user_date_idx;
DELETE FROM workout_sessions WHERE gym_id IS NULL;
ALTER TABLE workout_sessions ALTER COLUMN gym_id SET NOT NULL;
COMMIT;
