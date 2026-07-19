BEGIN;
ALTER TABLE accountability_partners
  ADD COLUMN invitation_expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days');
DELETE FROM accountability_partners older
USING accountability_partners newer
WHERE older.user_id = newer.user_id
  AND (older.updated_at, older.id) < (newer.updated_at, newer.id);
CREATE UNIQUE INDEX accountability_partners_one_per_user_idx ON accountability_partners (user_id);
ALTER TABLE notification_logs DROP CONSTRAINT notification_logs_notification_type_check;
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_notification_type_check
  CHECK (notification_type IN ('partner_invitation', 'invitation_accepted', 'workout_completed', 'workout_missed'));
CREATE UNIQUE INDEX notification_logs_one_workout_email_idx
  ON notification_logs (workout_session_id, notification_type)
  WHERE workout_session_id IS NOT NULL
    AND notification_type IN ('workout_completed', 'workout_missed');
COMMIT;
