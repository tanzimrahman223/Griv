BEGIN;
ALTER TABLE notification_logs
  ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count BETWEEN 1 AND 5),
  ADD COLUMN failure_type VARCHAR(20) CHECK (failure_type IN ('temporary', 'permanent')),
  ADD COLUMN next_retry_at TIMESTAMPTZ;
UPDATE notification_logs SET failure_type = 'permanent' WHERE status = 'failed';
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_failure_metadata_check CHECK (
  (status <> 'failed' AND failure_type IS NULL AND next_retry_at IS NULL)
  OR (status = 'failed' AND failure_type = 'permanent' AND next_retry_at IS NULL)
  OR (status = 'failed' AND failure_type = 'temporary' AND next_retry_at IS NOT NULL)
);
CREATE INDEX notification_logs_retry_idx ON notification_logs (next_retry_at)
  WHERE status = 'failed' AND failure_type = 'temporary';
COMMIT;
