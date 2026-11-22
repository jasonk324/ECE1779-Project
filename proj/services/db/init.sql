
BEGIN;

-- USERS
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

-- SESSIONS
CREATE TABLE sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'saved'
    CHECK (status IN ('saved', 'running', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ
);

CREATE INDEX sessions_user_idx
  ON sessions(user_id);

-- DEVICES
CREATE TABLE devices (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  config_device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  is_mobile BOOLEAN NOT NULL DEFAULT FALSE,
  position_x INTEGER NOT NULL DEFAULT 0 CHECK (position_x >= 0),
  position_y INTEGER NOT NULL DEFAULT 0 CHECK (position_y >= 0),
  update_interval_seconds DOUBLE PRECISION NOT NULL
    CHECK (
      update_interval_seconds > 0
      AND update_interval_seconds < 'Infinity'::DOUBLE PRECISION
    ),
  UNIQUE (session_id, config_device_id)
);

CREATE INDEX devices_session_idx
  ON devices(session_id);

-- SENSOR INFORMATION
CREATE TABLE sensor_info (
  id SERIAL PRIMARY KEY,
  device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data_type TEXT NOT NULL
    CHECK (data_type IN ('na', 'r', '2d', 'i', 's', 'b')),
  unit_name TEXT,
  UNIQUE (device_id, name)
);

-- SENSOR READINGS
CREATE TABLE sensor_readings (
  id BIGSERIAL PRIMARY KEY,
  sensor_id INTEGER NOT NULL REFERENCES sensor_info(id) ON DELETE CASCADE,
  event_id UUID NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  value JSONB NOT NULL,
  UNIQUE (sensor_id, event_id)
);

CREATE INDEX sensor_readings_sensor_time_idx
  ON sensor_readings(sensor_id, recorded_at DESC);

-- MOVEMENT HISTORY
CREATE TABLE movement_history (
  id BIGSERIAL PRIMARY KEY,
  device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  previous_x INTEGER NOT NULL,
  previous_y INTEGER NOT NULL,
  new_x INTEGER NOT NULL,
  new_y INTEGER NOT NULL,
  moved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX movement_history_device_time_idx
  ON movement_history(device_id, moved_at DESC);

-- DEVELOPMENT TEST USER AND DEFAULT SESSION
WITH seeded_user AS (
  INSERT INTO users (username, password_hash)
  VALUES ('test', '$2b$10$dPtzNVrW.DxoZj2kPDcrfu2rUuZcntB2ajybsTjnRQKml6MiAprX2')
  RETURNING id
)
INSERT INTO sessions (user_id, name)
SELECT id, 'Default Session'
FROM seeded_user;

COMMIT;


-- BEGIN;

-- CREATE TABLE IF NOT EXISTS users (
--     id SERIAL PRIMARY KEY,
--     username TEXT NOT NULL UNIQUE,
--     password_hash TEXT NOT NULL
-- );

-- CREATE TABLE IF NOT EXISTS devices (
--     id SERIAL PRIMARY KEY,
--     config_device_id TEXT NOT NULL UNIQUE,
--     user_id INTEGER NOT NULL REFERENCES users (id),
--     name TEXT NOT NULL,
--     update_interval_seconds DOUBLE PRECISION NOT NULL
--         CHECK (update_interval_seconds > 0 AND update_interval_seconds < 'Infinity'::DOUBLE PRECISION)
-- );

-- CREATE TABLE IF NOT EXISTS sensor_info (
--     id SERIAL PRIMARY KEY,
--     device_id INTEGER NOT NULL REFERENCES devices (id),
--     name TEXT NOT NULL,
--     data_type TEXT NOT NULL CHECK (data_type IN ('na', 'r', '2d', 'i', 's', 'b')),
--     unit_name TEXT,
--     UNIQUE (device_id, name)
-- );

-- CREATE TABLE IF NOT EXISTS sensor_readings (
--     id BIGSERIAL PRIMARY KEY,
--     sensor_id INTEGER NOT NULL REFERENCES sensor_info (id),
--     event_id UUID NOT NULL,
--     recorded_at TIMESTAMPTZ NOT NULL,
--     value JSONB NOT NULL,
--     UNIQUE (sensor_id, event_id)
-- );

-- CREATE INDEX IF NOT EXISTS sensor_readings_sensor_time_idx
--     ON sensor_readings (sensor_id, recorded_at DESC);

-- -- Hardcoded test user for local development (username: test, password: test123).
-- INSERT INTO users (username, password_hash)
-- VALUES ('test', '$2b$10$dPtzNVrW.DxoZj2kPDcrfu2rUuZcntB2ajybsTjnRQKml6MiAprX2')
-- ON CONFLICT (username) DO NOTHING;

-- COMMIT;
