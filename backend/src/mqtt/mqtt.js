// Shared MQTT topics and helpers used by the manager, simulator, and ingesters.
//
// Telemetry path:
//   device/simulator --publish--> devices/<sessionId>/<deviceId>/telemetry
//   ingesters (shared subscription) --store--> PostgreSQL
//   ingesters --publish--> events/users/<userId>  (consumed by managers for WebSocket push)
import { randomUUID } from "node:crypto";
import mqtt from "mqtt";

export const TELEMETRY_QOS = 1;
export const TELEMETRY_SUBSCRIPTION = "devices/+/+/telemetry";
export const INITIALIZE_TOPIC = "ingestion/initialize";
export const INGESTER_SHARE_GROUP = "ingesters";
const READY_TOPIC_PATTERN = /^ingestion\/ready\/[a-f0-9-]{36}$/;
const TELEMETRY_TOPIC_PATTERN = /^devices\/([1-9]\d*)\/([a-zA-Z0-9_-]{1,100})\/telemetry$/;

export function telemetryTopic(sessionId, deviceId) {
  return `devices/${sessionId}/${deviceId}/telemetry`;
}

export function parseTelemetryTopic(topic) {
  const match = TELEMETRY_TOPIC_PATTERN.exec(topic);
  if (!match) return null;
  const sessionId = Number(match[1]);
  return Number.isSafeInteger(sessionId) ? { sessionId, deviceId: match[2] } : null;
}

// Live service stats for the System dashboard: metrics/<role>/<instanceId>.
export const METRICS_SUBSCRIPTION = "metrics/+/+";
export function metricsTopic(role, instanceId) {
  return `metrics/${role}/${instanceId}`;
}

export function userEventsTopic(userId) {
  return `events/users/${userId}`;
}

export function isReadyTopic(topic) {
  return typeof topic === "string" && READY_TOPIC_PATTERN.test(topic);
}

export function sharedTopic(topic) {
  return `$share/${INGESTER_SHARE_GROUP}/${topic}`;
}

/**
 * Confirms that at least one ingester is connected (and can reach PostgreSQL) before a device
 * is told to start publishing. Returns the connection details handed to the device.
 */
export async function initializeDevice(sessionId, deviceId) {
  const brokerUrl = process.env.MQTT_URL;
  const endpoint = process.env.MQTT_PUBLIC_URL || brokerUrl;
  if (!brokerUrl) throw new Error("MQTT_URL is not configured");

  const replyTopic = `ingestion/ready/${randomUUID()}`;
  const deviceKey = `${sessionId}/${deviceId}`;
  const client = mqtt.connect(brokerUrl, {
    protocolVersion: 5,
    reconnectPeriod: 0,
    connectTimeout: 5000,
  });

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Ingester readiness timed out")), 5000);
      const finish = (callback) => (value) => {
        clearTimeout(timeout);
        callback(value);
      };
      const done = finish(resolve);
      const fail = finish(reject);

      client.once("error", fail);
      client.once("close", () => fail(new Error("MQTT connection closed")));
      client.on("message", (topic, payload, packet) => {
        if (topic === replyTopic && !packet.retain && payload.toString() === deviceKey) done();
      });
      client.once("connect", async () => {
        try {
          const [subscription] = await client.subscribeAsync(replyTopic, { qos: 1 });
          if (subscription.qos > 2) throw new Error("MQTT reply subscription rejected");
          await client.publishAsync(INITIALIZE_TOPIC, deviceKey, {
            qos: 1,
            properties: { responseTopic: replyTopic },
          });
        } catch (error) {
          fail(error);
        }
      });
    });

    return { endpoint, topic: telemetryTopic(sessionId, deviceId), qos: TELEMETRY_QOS };
  } finally {
    await client.endAsync(true);
  }
}
