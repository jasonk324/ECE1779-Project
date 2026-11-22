import { validateReadings } from "./validation.js";

export async function storeDeviceReadings(pool, {
  deviceId,
  sessionId,
  userId = null,
  readings,
}) {
  const validationError = validateReadings(readings);
  if (validationError) return { status: 400, body: { error: validationError }, events: [] };

  const deviceResult = await pool.query(
    `SELECT d.id, d.config_device_id, d.session_id, s.user_id
     FROM devices d
     JOIN sessions s ON s.id = d.session_id
     WHERE d.config_device_id = $1
       AND d.session_id = $2
       AND ($3::integer IS NULL OR s.user_id = $3)`,
    [deviceId, sessionId, userId]
  );

  const device = deviceResult.rows[0];
  if (!device) {
    return { status: 404, body: { error: "Device not found" }, events: [] };
  }

  const sensorResult = await pool.query(
    "SELECT id, name FROM sensor_info WHERE device_id = $1",
    [device.id]
  );
  const sensorIds = new Map(sensorResult.rows.map((sensor) => [sensor.name, sensor.id]));

  if (readings.some((reading) => !sensorIds.has(reading.sensorname))) {
    return { status: 400, body: { error: "One or more readings reference an unknown sensor" }, events: [] };
  }

  const db = await pool.connect();
  const events = [];

  try {
    await db.query("BEGIN");

    for (const reading of readings) {
      const { rows: [inserted] } = await db.query(
        `INSERT INTO sensor_readings (sensor_id, event_id, recorded_at, value)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (sensor_id, event_id) DO NOTHING
         RETURNING event_id, recorded_at, value`,
        [
          sensorIds.get(reading.sensorname),
          reading.event_id,
          new Date(reading.recorded_at),
          JSON.stringify(reading.value),
        ]
      );

      if (inserted) {
        events.push({
          type: "sensor_reading",
          deviceid: device.config_device_id,
          sessionid: device.session_id,
          sensorname: reading.sensorname,
          event_id: inserted.event_id,
          recorded_at: inserted.recorded_at,
          value: inserted.value,
        });
      }
    }

    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }

  return {
    status: 200,
    body: {
      deviceid: device.config_device_id,
      sessionid: device.session_id,
      accepted: readings.length,
      inserted: events.length,
    },
    events: events.map((event) => ({ userId: device.user_id, message: event })),
  };
}
