
import mqtt from "mqtt";
import pg from "pg";
import {
  deviceIdPattern,
  initializationTopic,
  telemetryTopic
} from "../helpers/mqttmanager.js";

const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });

pool.on("error", (error) =>
  console.error("PostgreSQL connection error:", error.message)
);

await pool.query("SELECT 1");

const client = mqtt.connect(process.env.MQTT_URL, {
  protocolVersion: 5,
  resubscribe: false
});

client.on("error", (error) =>
  console.error("MQTT connection error:", error.message)
);

client.on("connect", async () => {
  try {
    for (const topic of [
      telemetryTopic,
      "devices/+/+/telemetry",
      initializationTopic
    ]) {
      const [subscription] = await client.subscribeAsync(
        `$share/ingesters/${topic}`,
        { qos: 1 }
      );

      if (subscription.qos !== 1) {
        throw new Error(`Subscription rejected: ${topic}`);
      }
    }

    console.log("Ingester subscribed to MQTT");
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
});

async function handlePacket(packet) {
  if (packet.retain) return;

  const { topic, payload } = packet;

  if (topic === initializationTopic) {
    const deviceId = payload.toString();
    const replyTopic = packet.properties?.responseTopic;

    if (
      deviceIdPattern.test(deviceId) &&
      /^ingestion\/ready\/[a-f0-9-]{36}$/.test(replyTopic)
    ) {
      await pool.query("SELECT 1");

      client.publish(replyTopic, deviceId, { qos: 1 }, (error) => {
        if (error) {
          console.error("MQTT readiness reply failed:", error.message);
        }
      });
    }

    return;
  }

  // Support both legacy and session-aware telemetry topics.
  const parts = topic.split("/");
  let deviceId;
  let sessionId = null;

  if (
    parts.length === 3 &&
    parts[0] === "devices" &&
    parts[2] === "telemetry"
  ) {
    deviceId = parts[1];
  } else if (
    parts.length === 4 &&
    parts[0] === "devices" &&
    parts[3] === "telemetry"
  ) {
    sessionId = Number(parts[1]);
    deviceId = parts[2];

    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) return;
  } else {
    return;
  }

  if (!deviceIdPattern.test(deviceId)) return;

  let reading;

  try {
    reading = JSON.parse(payload.toString());
  } catch {
    return;
  }

  if (
    !reading ||
    typeof reading.sensorname !== "string" ||
    typeof reading.event_id !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(reading.event_id) ||
    typeof reading.recorded_at !== "string" ||
    !Number.isFinite(Date.parse(reading.recorded_at)) ||
    !Object.hasOwn(reading, "value")
  ) {
    return;
  }

  // Insert the reading. RETURNING is empty if ON CONFLICT ignores a duplicate.
  const { rows: [inserted] } = await pool.query(
    `INSERT INTO sensor_readings (sensor_id, event_id, recorded_at, value)
     SELECT sensor_info.id, $2, $3, $4::jsonb
     FROM sensor_info
     JOIN devices ON devices.id = sensor_info.device_id
     WHERE devices.config_device_id = $1
       AND sensor_info.name = $5
       AND ($6::integer IS NULL OR devices.session_id = $6)
       AND (
         $6::integer IS NOT NULL OR
         (SELECT COUNT(*) FROM devices d2 WHERE d2.config_device_id = $1) = 1
       )
     ON CONFLICT (sensor_id, event_id) DO NOTHING
     RETURNING sensor_id, event_id, recorded_at, value`,
    [
      deviceId,
      reading.event_id,
      new Date(reading.recorded_at),
      JSON.stringify(reading.value),
      reading.sensorname,
      sessionId
    ]
  );

  // Do not notify for duplicate or unmatched readings.
  if (!inserted) return;

  // Resolve the actual session ID, including for legacy MQTT topics.
  const { rows: [metadata] } = await pool.query(
    `SELECT
       devices.config_device_id AS deviceid,
       devices.session_id AS sessionid,
       sensor_info.name AS sensorname
     FROM sensor_info
     JOIN devices ON devices.id = sensor_info.device_id
     WHERE sensor_info.id = $1`,
    [inserted.sensor_id]
  );

  if (!metadata) return;

  const event = {
    type: "sensor_reading",
    deviceid: metadata.deviceid,
    sessionid: metadata.sessionid,
    sensorname: metadata.sensorname,
    event_id: inserted.event_id,
    recorded_at: inserted.recorded_at,
    value: inserted.value
  };

  // PostgreSQL delivers this notification to every Manager listening
  // on the sensor_reading channel.
  await pool.query(
    "SELECT pg_notify($1, $2)",
    ["sensor_reading", JSON.stringify(event)]
  );
}

client.handleMessage = (packet, done) => {
  handlePacket(packet).then(
    () => done(),
    (error) => {
      console.error("Ingestion failed:", error.message);
      done(error);
    }
  );
};
