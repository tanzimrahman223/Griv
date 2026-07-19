BEGIN;

CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  first_name VARCHAR(100) NOT NULL CHECK (length(btrim(first_name)) > 0),
  last_name VARCHAR(100) NOT NULL CHECK (length(btrim(last_name)) > 0),
  email VARCHAR(320) NOT NULL CHECK (email = lower(btrim(email)) AND position('@' IN email) > 1),
  password_hash TEXT NOT NULL CHECK (length(password_hash) >= 20),
  timezone VARCHAR(100) NOT NULL DEFAULT 'UTC' CHECK (length(btrim(timezone)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX users_email_unique_idx ON users (lower(email));

CREATE TABLE gyms (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL CHECK (length(btrim(name)) > 0),
  address TEXT NOT NULL CHECK (length(btrim(address)) > 0),
  latitude NUMERIC(9, 6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(10, 6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  verification_radius_meters INTEGER NOT NULL DEFAULT 150 CHECK (verification_radius_meters BETWEEN 25 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (id, user_id)
);

CREATE TABLE workout_schedules (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  required_minutes INTEGER NOT NULL CHECK (required_minutes BETWEEN 1 AND 1440),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, weekday)
);

CREATE TABLE workout_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gym_id BIGINT NOT NULL,
  scheduled_date DATE NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  required_minutes INTEGER NOT NULL CHECK (required_minutes BETWEEN 1 AND 1440),
  verified_seconds INTEGER NOT NULL DEFAULT 0 CHECK (verified_seconds >= 0),
  status VARCHAR(20) NOT NULL CHECK (status IN ('active', 'completed', 'abandoned', 'invalid', 'missed')),
  starting_latitude NUMERIC(9, 6) CHECK (starting_latitude BETWEEN -90 AND 90),
  starting_longitude NUMERIC(10, 6) CHECK (starting_longitude BETWEEN -180 AND 180),
  ending_latitude NUMERIC(9, 6) CHECK (ending_latitude BETWEEN -90 AND 90),
  ending_longitude NUMERIC(10, 6) CHECK (ending_longitude BETWEEN -180 AND 180),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((starting_latitude IS NULL) = (starting_longitude IS NULL)),
  CHECK ((ending_latitude IS NULL) = (ending_longitude IS NULL)),
  CHECK (completed_at IS NULL OR started_at IS NULL OR completed_at >= started_at),
  CHECK (status <> 'active' OR started_at IS NOT NULL),
  CHECK (status <> 'completed' OR completed_at IS NOT NULL),
  UNIQUE (id, user_id),
  FOREIGN KEY (gym_id, user_id) REFERENCES gyms(id, user_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX workout_sessions_one_active_per_user_idx ON workout_sessions (user_id) WHERE status = 'active';
CREATE INDEX workout_sessions_user_date_idx ON workout_sessions (user_id, scheduled_date DESC);
CREATE INDEX workout_sessions_gym_idx ON workout_sessions (gym_id);
CREATE INDEX workout_sessions_status_date_idx ON workout_sessions (status, scheduled_date);

CREATE TABLE location_samples (
  id BIGSERIAL PRIMARY KEY,
  workout_session_id BIGINT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  latitude NUMERIC(9, 6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(10, 6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_meters NUMERIC(10, 2) NOT NULL CHECK (accuracy_meters >= 0),
  distance_from_gym_meters NUMERIC(12, 2) NOT NULL CHECK (distance_from_gym_meters >= 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_within_geofence BOOLEAN NOT NULL
);
CREATE INDEX location_samples_session_recorded_idx ON location_samples (workout_session_id, recorded_at);

CREATE TABLE accountability_partners (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL CHECK (length(btrim(name)) > 0),
  email VARCHAR(320) NOT NULL CHECK (email = lower(btrim(email)) AND position('@' IN email) > 1),
  invitation_token VARCHAR(128) NOT NULL UNIQUE CHECK (length(invitation_token) >= 32),
  invitation_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (invitation_status IN ('pending', 'accepted', 'declined', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX accountability_partners_user_email_unique_idx ON accountability_partners (user_id, lower(email));

CREATE TABLE notification_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workout_session_id BIGINT,
  recipient_email VARCHAR(320) NOT NULL CHECK (recipient_email = lower(btrim(recipient_email)) AND position('@' IN recipient_email) > 1),
  notification_type VARCHAR(30) NOT NULL CHECK (notification_type IN ('partner_invitation', 'workout_completed', 'workout_missed')),
  provider_message_id VARCHAR(255),
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (status <> 'sent' OR sent_at IS NOT NULL),
  CHECK (status <> 'failed' OR error_message IS NOT NULL),
  FOREIGN KEY (workout_session_id, user_id)
    REFERENCES workout_sessions(id, user_id)
    ON DELETE SET NULL (workout_session_id)
);
CREATE INDEX notification_logs_user_created_idx ON notification_logs (user_id, created_at DESC);
CREATE INDEX notification_logs_session_idx ON notification_logs (workout_session_id);
CREATE INDEX notification_logs_status_idx ON notification_logs (status) WHERE status IN ('pending', 'failed');
CREATE UNIQUE INDEX notification_logs_provider_message_unique_idx ON notification_logs (provider_message_id) WHERE provider_message_id IS NOT NULL;

CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER gyms_set_updated_at BEFORE UPDATE ON gyms FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER workout_schedules_set_updated_at BEFORE UPDATE ON workout_schedules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER workout_sessions_set_updated_at BEFORE UPDATE ON workout_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER accountability_partners_set_updated_at BEFORE UPDATE ON accountability_partners FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
