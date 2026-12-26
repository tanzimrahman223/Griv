BEGIN;
CREATE TABLE griv_goals (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner_email TEXT NOT NULL,
  partner_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  partner_phone TEXT,
  partner_sms_consent BOOLEAN NOT NULL DEFAULT FALSE,
  invite_nonce TEXT NOT NULL,
  title VARCHAR(120) NOT NULL,
  daily_action VARCHAR(500) NOT NULL,
  category VARCHAR(30) NOT NULL,
  verification TEXT NOT NULL CHECK (verification IN ('photo','location','timer','partner')),
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 480),
  penalty INTEGER NOT NULL CHECK (penalty BETWEEN 1 AND 100),
  duration INTEGER NOT NULL CHECK (duration BETWEEN 1 AND 365),
  cadence TEXT NOT NULL CHECK (cadence IN ('daily','weekdays')),
  deadline TIME NOT NULL,
  timezone TEXT NOT NULL,
  latitude DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','declined','cancelled','finished')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  CHECK (verification <> 'location' OR (latitude IS NOT NULL AND longitude IS NOT NULL))
);
CREATE INDEX griv_goals_owner_idx ON griv_goals(user_id);
CREATE INDEX griv_goals_partner_idx ON griv_goals(partner_id);
CREATE TABLE griv_tasks (
  id BIGSERIAL PRIMARY KEY,
  goal_id BIGINT NOT NULL REFERENCES griv_goals(id) ON DELETE CASCADE,
  task_date DATE NOT NULL,
  opens_at TIMESTAMPTZ NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','review','verified','missed','rejected','cancelled')),
  timer_started_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  evidence BYTEA,
  evidence_type TEXT,
  note VARCHAR(500),
  points INTEGER NOT NULL DEFAULT 0,
  UNIQUE(goal_id, task_date)
);
CREATE INDEX griv_tasks_due_idx ON griv_tasks(due_at) WHERE status='pending';
CREATE TABLE griv_notices (
  id BIGSERIAL PRIMARY KEY,
  goal_id BIGINT NOT NULL REFERENCES griv_goals(id) ON DELETE CASCADE,
  task_id BIGINT REFERENCES griv_tasks(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('invite','review','missed','rejected')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','unconfigured')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  UNIQUE(task_id,kind)
);
COMMIT;
