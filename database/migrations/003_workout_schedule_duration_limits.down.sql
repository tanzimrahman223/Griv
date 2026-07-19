BEGIN;
ALTER TABLE workout_schedules DROP CONSTRAINT IF EXISTS workout_schedules_required_minutes_check;
ALTER TABLE workout_schedules ADD CONSTRAINT workout_schedules_required_minutes_check
  CHECK (required_minutes BETWEEN 1 AND 1440);
COMMIT;
