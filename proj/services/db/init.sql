BEGIN;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
    id SERIAL PRIMARY KEY,
    config_device_id TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users (id),
    name TEXT NOT NULL,
    update_interval_seconds DOUBLE PRECISION NOT NULL
        CHECK (update_interval_seconds > 0 AND update_interval_seconds < 'Infinity'::DOUBLE PRECISION)
);

CREATE TABLE IF NOT EXISTS sensor_info (
    id SERIAL PRIMARY KEY,
    device_id INTEGER NOT NULL REFERENCES devices (id),
    name TEXT NOT NULL,
    data_type TEXT NOT NULL CHECK (data_type IN ('na', 'r', '2d', 'i', 's', 'b')),
    unit_name TEXT,
    UNIQUE (device_id, name)
);

CREATE TABLE IF NOT EXISTS sensor_readings (
    id BIGSERIAL PRIMARY KEY,
    sensor_id INTEGER NOT NULL REFERENCES sensor_info (id),
    event_id UUID NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    value JSONB NOT NULL,
    UNIQUE (sensor_id, event_id)
);

CREATE INDEX IF NOT EXISTS sensor_readings_sensor_time_idx
    ON sensor_readings (sensor_id, recorded_at DESC);

-- Hardcoded test user for local development (username: test, password: test123).
INSERT INTO users (username, password_hash)
VALUES ('test', '$2b$10$dPtzNVrW.DxoZj2kPDcrfu2rUuZcntB2ajybsTjnRQKml6MiAprX2')
ON CONFLICT (username) DO NOTHING;

COMMIT;
