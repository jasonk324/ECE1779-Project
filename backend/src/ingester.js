// Ingestion worker. Run as many replicas as needed: the broker load-balances telemetry across
// them through an MQTT shared subscription, so each message is handled by exactly one ingester.
//
// A message is acknowledged (PUBACK) only after its readings are committed to PostgreSQL. If the
// database is unavailable the ingester keeps retrying instead of acknowledging, so the broker
// keeps holding the backlog rather than the readings being dropped.
import http from "node:http";
import mqtt from "mqtt";
import pool from "./db/pool.js";
import { storeDeviceReadings } from "./services/telemetryService.js";
import { createLatencyWindow, createProcessSampler, startStatsPublisher } from "./metrics/stats.js";
import { writePrometheusMetrics } from "./metrics/prometheus.js";
import {
  INITIALIZE_TOPIC,
  TELEMETRY_QOS,
  TELEMETRY_SUBSCRIPTION,
  isReadyTopic,
  parseTelemetryTopic,
  sharedTopic,
  userEventsTopic,
} from "./mqtt/mqtt.js";

const mqttUrl = process.env.MQTT_URL;
const healthPort = Number(process.env.PORT || 5000);
if (!mqttUrl) throw new Error("MQTT_URL is not configured");

const stats = {
  startedAt: new Date().toISOString(),
  messages: 0,
  readingsInserted: 0,
  rejected: 0,
  retries: 0,
};
let shuttingDown = false;
let inProgress = 0;
// End-to-end latency: device timestamp (recorded_at) -> committed in PostgreSQL.
const latency = createLatencyWindow();

await pool.query("SELECT 1");

const client = mqtt.connect(mqttUrl, { protocolVersion: 5, resubscribe: false });
client.on("error", (error) => console.error("MQTT connection error:", error.message));
client.on("connect", async () => {
  try {
    for (const topic of [TELEMETRY_SUBSCRIPTION, INITIALIZE_TOPIC]) {
      const [subscription] = await client.subscribeAsync(sharedTopic(topic), { qos: TELEMETRY_QOS });
      if (subscription.qos !== TELEMETRY_QOS) throw new Error(`Subscription rejected: ${topic}`);
    }
    console.log("Ingester subscribed to MQTT");
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Retries transient failures (e.g. database restarting) with backoff until it succeeds.
async function withRetry(task) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (shuttingDown && attempt >= 3) throw error;
      stats.retries += 1;
      const delay = Math.min(250 * 2 ** attempt, 5000);
      console.error(`Ingestion failed (${error.message}); retrying in ${delay}ms`);
      await sleep(delay);
    }
  }
}

async function handleInitialize(packet) {
  const deviceKey = packet.payload.toString();
  const replyTopic = packet.properties?.responseTopic;
  if (!/^[1-9]\d*\/[a-zA-Z0-9_-]{1,100}$/.test(deviceKey) || !isReadyTopic(replyTopic)) return;

  await withRetry(() => pool.query("SELECT 1"));
  // Queue the reply without waiting for its PUBACK while handling an incoming packet.
  client.publish(replyTopic, deviceKey, { qos: 1 }, (error) => {
    if (error) console.error("MQTT readiness reply failed:", error.message);
  });
}

async function handleTelemetry(packet) {
  const target = parseTelemetryTopic(packet.topic);
  let body;
  try {
    body = JSON.parse(packet.payload.toString());
  } catch {
    body = null;
  }
  if (!target || !body || typeof body !== "object") {
    stats.rejected += 1;
    return;
  }

  const result = await withRetry(() => storeDeviceReadings(pool, {
    deviceId: target.deviceId,
    sessionId: target.sessionId,
    readings: body.readings,
  }));
  if (result.status >= 400) {
    stats.rejected += 1;
    return;
  }

  stats.readingsInserted += result.body.inserted;
  const committedAt = Date.now();
  for (const event of result.events) {
    latency.add(committedAt - new Date(event.message.recorded_at).getTime());
  }
  // Live updates for dashboards: managers subscribe to the topics of users with an open WebSocket.
  for (const event of result.events) {
    client.publish(userEventsTopic(event.userId), JSON.stringify(event.message), { qos: 0 });
  }
}

async function handlePacket(packet) {
  if (packet.retain) return;
  stats.messages += 1;
  if (packet.topic === INITIALIZE_TOPIC) return handleInitialize(packet);
  return handleTelemetry(packet);
}

// mqtt.js calls handleMessage one packet at a time and sends the PUBACK when `done` is called.
client.handleMessage = (packet, done) => {
  inProgress += 1;
  handlePacket(packet).then(
    () => done(),
    (error) => {
      console.error("Ingestion failed:", error.message);
      done(error);
    },
  ).finally(() => { inProgress -= 1; });
};

const healthServer = http.createServer((req, res) => {
  if (req.url === "/health") {
    const ok = client.connected && !shuttingDown;
    res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ status: ok ? "ok" : "unavailable" }));
  }
  if (req.url === "/metrics") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ...stats, inProgress }));
  }
  if (req.method === "GET" && req.url === "/metrics/prometheus") {
    return writePrometheusMetrics(res, [
      ["ece1779_ingester_messages_total", "counter", stats.messages],
      ["ece1779_ingester_readings_total", "counter", stats.readingsInserted],
      ["ece1779_ingester_rejected_total", "counter", stats.rejected],
      ["ece1779_ingester_retries_total", "counter", stats.retries],
      ["ece1779_ingester_in_progress", "gauge", inProgress],
    ]);
  }
  res.writeHead(404).end();
});
healthServer.listen(healthPort, () => console.log(`Ingester health on port ${healthPort}`));

// Live stats for the System dashboard (rates are per second over the last reporting window).
const sampleProcess = createProcessSampler();
let previous = { ...stats, at: Date.now() };
const statsPublisher = startStatsPublisher({
  mqttUrl,
  role: "ingester",
  collect() {
    const now = Date.now();
    const seconds = Math.max((now - previous.at) / 1000, 0.001);
    const rate = (key) => Math.round(((stats[key] - previous[key]) / seconds) * 10) / 10;
    const snapshot = {
      messagesPerSec: rate("messages"),
      readingsPerSec: rate("readingsInserted"),
      rejectedPerSec: rate("rejected"),
      retriesPerSec: rate("retries"),
      latency: latency.drain(),
      inProgress,
      totals: { messages: stats.messages, readings: stats.readingsInserted, rejected: stats.rejected, retries: stats.retries },
      startedAt: stats.startedAt,
      ...sampleProcess(),
    };
    previous = { ...stats, at: now };
    return snapshot;
  },
});

// Graceful shutdown (e.g. scale-down): stop receiving, finish in-flight messages, then disconnect.
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; draining ingester`);
  setTimeout(() => process.exit(1), 20000).unref();
  try {
    await client.unsubscribeAsync([sharedTopic(TELEMETRY_SUBSCRIPTION), sharedTopic(INITIALIZE_TOPIC)]);
  } catch (error) {
    console.error("Unsubscribe failed:", error.message);
  }
  let idleChecks = 0;
  while (idleChecks < 5) {
    idleChecks = inProgress === 0 ? idleChecks + 1 : 0;
    await sleep(100);
  }
  await client.endAsync(false);
  await statsPublisher.stop();
  healthServer.close();
  await pool.end();
  process.exit(0);
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
