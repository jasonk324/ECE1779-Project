
import { randomUUID } from "node:crypto";
import mqtt from "mqtt";

export const initializationTopic = "ingestion/initialize";
export const telemetryTopic = "devices/+/telemetry";
export const deviceIdPattern = /^[a-zA-Z0-9_-]{1,100}$/;

// Changed to fit 6 databases instead of 4
// Accepts sessionId so telemetry can be associated with the correct session.
export async function initializeDevice(deviceId, sessionId) {
    const brokerUrl = process.env.MQTT_URL;
    const endpoint = process.env.MQTT_PUBLIC_URL;
    if (!brokerUrl || !endpoint) throw new Error("MQTT URLs are not configured");

    // Changed to fit 6 databases instead of 4
    // Ensures the device has a valid session before generating its MQTT topic.
    if (!Number.isSafeInteger(sessionId) || sessionId <= 0)
        throw new Error("Invalid session ID");

    const replyTopic = `ingestion/ready/${randomUUID()}`;
    const client = mqtt.connect(brokerUrl, {
        protocolVersion: 5,
        reconnectPeriod: 0,
        connectTimeout: 5000,
    });

    try {
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("Ingester readiness timed out")), 5000);
            client.once("error", reject);
            client.once("close", () => reject(new Error("MQTT connection closed")));
            client.on("message", (topic, payload, packet) => {
                if (topic === replyTopic && !packet.retain && payload.toString() === deviceId) resolve();
            });
            client.once("connect", async () => {
                try {
                    const [subscription] = await client.subscribeAsync(replyTopic);
                    if (subscription.qos > 2) throw new Error("MQTT reply subscription rejected");
                    await client.publishAsync(initializationTopic, deviceId, {
                        qos: 1,
                        properties: { responseTopic: replyTopic },
                    });
                } catch (error) {
                    reject(error);
                }
            });
            client.once("end", () => clearTimeout(timeout));
        });

        // Changed to fit 6 databases instead of 4
        // MQTT telemetry topics now identify both the session and device.
        return { endpoint, topic: `devices/${sessionId}/${deviceId}/telemetry`, qos: 1 };
    } finally {
        await client.endAsync(true);
    }
}
