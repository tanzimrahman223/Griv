BEGIN;
ALTER TABLE users DROP COLUMN missed_emails_enabled, DROP COLUMN completion_emails_enabled;
COMMIT;
