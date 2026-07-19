BEGIN;
CREATE TABLE security_rate_limits (
  key_hash CHAR(64) PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  attempt_count INTEGER NOT NULL CHECK (attempt_count > 0),
  reset_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX security_rate_limits_reset_idx ON security_rate_limits (reset_at);
COMMIT;
