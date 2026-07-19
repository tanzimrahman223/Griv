BEGIN;

ALTER TABLE users
  ADD COLUMN location_sample_retention_days INTEGER NOT NULL DEFAULT 90
  CHECK (location_sample_retention_days IN (30, 90, 180, 365));

CREATE INDEX location_samples_recorded_at_idx ON location_samples (recorded_at);

COMMIT;
