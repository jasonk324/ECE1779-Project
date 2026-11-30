import { validateDeviceRegistration } from "./validation.js";

export async function registerDevice(pool, { ownerId, sessionId, data }) {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0 ||
      !Number.isSafeInteger(sessionId) || sessionId <= 0) {
    return { status: 400, body: { error: "A valid owner and session are required" } };
  }

  const validationError = validateDeviceRegistration(data);
  if (validationError) return { status: 400, body: { error: validationError } };

  const sessionResult = await pool.query(
    "SELECT id FROM sessions WHERE id = $1 AND user_id = $2",
    [sessionId, ownerId]
  );
  if (!sessionResult.rows[0]) {
    return { status: 404, body: { error: "Session not found" } };
  }

  const {
    deviceid,
    devicename,
    updateintervalseconds,
    sensors,
    positionx = 0,
    positiony = 0,
  } = data;

  const db = await pool.connect();
  try {
    await db.query("BEGIN");

    const { rows: [device] } = await db.query(
      `INSERT INTO devices (
        session_id, config_device_id, name, update_interval_seconds,
        position_x, position_y
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (session_id, config_device_id) DO UPDATE
        SET name = EXCLUDED.name,
            update_interval_seconds = EXCLUDED.update_interval_seconds
      RETURNING id`,
      [sessionId, deviceid, devicename.trim(), updateintervalseconds,
       positionx, positiony]
    );

    for (const sensor of sensors) {
      await db.query(
        `INSERT INTO sensor_info (device_id, name, data_type, unit_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (device_id, name) DO UPDATE
           SET data_type = EXCLUDED.data_type,
               unit_name = EXCLUDED.unit_name`,
        [device.id, sensor.sensorname.trim(), sensor.unit, sensor.unitname?.trim() || null]
      );
    }

    await db.query("COMMIT");

    return {
      status: 200,
      body: {
        deviceid,
        sessionid: sessionId,
        device: {
          deviceid,
          devicename: devicename.trim(),
          sessionid: sessionId,
          positionx,
          positiony,
          updateintervalseconds,
          sensors: sensors.map((sensor) => ({
            sensorname: sensor.sensorname.trim(),
            unit: sensor.unit,
            unitname: sensor.unitname?.trim() || null,
            value: null,
            recorded_at: null,
          })),
        },
        ownerId,
      },
    };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
