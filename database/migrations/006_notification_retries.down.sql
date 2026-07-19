BEGIN;
DROP INDEX notification_logs_retry_idx;
ALTER TABLE notification_logs DROP CONSTRAINT notification_logs_failure_metadata_check;
ALTER TABLE notification_logs DROP COLUMN next_retry_at, DROP COLUMN failure_type, DROP COLUMN attempt_count;
COMMIT;
