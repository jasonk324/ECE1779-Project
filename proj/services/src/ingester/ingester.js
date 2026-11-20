import mqtt from "mqtt";
import pg from "pg";
import { deviceIdPattern, initializationTopic, telemetryTopic } from "../MQTT/mqttmanager.js";

const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on("error", (error) => console.error("PostgreSQL connection error:", error.message));
await pool.query("SELECT 1");

const client = mqtt.connect(process.env.MQTT_URL, { protocolVersion: 5, resubscribe: false });
client.on("error", (error) => console.error("MQTT connection error:", error.message));
client.on("connect", async () => {
    try {
        for (const topic of [telemetryTopic, initializationTopic]) {
            const [subscription] = await client.subscribeAsync(`$share/ingesters/${topic}`, { qos: 1 });
            if (subscription.qos !== 1) throw new Error(`Subscription rejected: ${topic}`);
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
        if (deviceIdPattern.test(deviceId) && /^ingestion\/ready\/[a-f0-9-]{36}$/.test(replyTopic)) {
            await pool.query("SELECT 1");
            // Queue the reply without waiting for a PUBACK while handling an incoming packet.
            client.publish(replyTopic, deviceId, { qos: 1 }, (error) => {
                if (error) console.error("MQTT readiness reply failed:", error.message);
            });
        }
        return;
    }

    const [, deviceId] = topic.split("/");
    let reading;
    try {
        reading = JSON.parse(payload.toString());
    } catch {
        return;
    }
    if (!reading || typeof reading.sensorname !== "string" ||
        typeof reading.event_id !== "string" ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(reading.event_id) ||
        typeof reading.recorded_at !== "string" || !Number.isFinite(Date.parse(reading.recorded_at)) ||
        !Object.hasOwn(reading, "value")) return;

    await pool.query(
        `INSERT INTO sensor_readings (sensor_id, event_id, recorded_at, value)
         SELECT sensor_info.id, $2, $3, $4::jsonb
         FROM sensor_info JOIN devices ON devices.id = sensor_info.device_id
         WHERE devices.config_device_id = $1 AND sensor_info.name = $5
         ON CONFLICT (sensor_id, event_id) DO NOTHING`,
        [deviceId, reading.event_id, new Date(reading.recorded_at), JSON.stringify(reading.value), reading.sensorname],
    );
}

client.handleMessage = (packet, done) => {
    handlePacket(packet).then(() => done(), (error) => {
        console.error("Ingestion failed:", error.message);
        done(error);
    });
};
