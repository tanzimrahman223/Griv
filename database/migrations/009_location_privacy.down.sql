BEGIN;
DROP INDEX IF EXISTS location_samples_recorded_at_idx;
ALTER TABLE users DROP COLUMN IF EXISTS location_sample_retention_days;
COMMIT;
