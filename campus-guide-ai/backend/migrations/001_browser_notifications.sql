-- Browser-scoped schedules and Web Push delivery state.
-- Apply once to the existing Neon database after reviewing this additive migration.

CREATE TABLE IF NOT EXISTS notification_profiles (
  browser_key_hash TEXT PRIMARY KEY,
  time_zone TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_subscriptions (
  browser_key_hash TEXT PRIMARY KEY REFERENCES notification_profiles(browser_key_hash) ON DELETE CASCADE,
  encrypted_subscription TEXT NOT NULL,
  nonce TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_schedule_entries (
  browser_key_hash TEXT NOT NULL REFERENCES notification_profiles(browser_key_hash) ON DELETE CASCADE,
  class_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 5),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (browser_key_hash, class_id),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_notification_schedule_day_time
  ON notification_schedule_entries(day_of_week, start_time);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  browser_key_hash TEXT NOT NULL,
  class_id TEXT NOT NULL,
  class_start_at TIMESTAMPTZ NOT NULL,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('10_minutes', 'start')),
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (browser_key_hash, class_id, class_start_at, reminder_type)
);
