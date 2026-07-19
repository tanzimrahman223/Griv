BEGIN;
DROP INDEX notification_logs_one_workout_email_idx;
ALTER TABLE notification_logs DROP CONSTRAINT notification_logs_notification_type_check;
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_notification_type_check
  CHECK (notification_type IN ('partner_invitation', 'workout_completed', 'workout_missed'));
DROP INDEX accountability_partners_one_per_user_idx;
ALTER TABLE accountability_partners DROP COLUMN invitation_expires_at;
COMMIT;
