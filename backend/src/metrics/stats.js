// Small helpers for the live System dashboard. Every service (ingester, manager, simulator)
// publishes a stats snapshot over MQTT every STATS_INTERVAL_MS; the managers aggregate them.
import os from "node:os";
import mqtt from "mqtt";
import { metricsTopic } from "../mqtt/mqtt.js";

export const STATS_INTERVAL_MS = Number(process.env.STATS_INTERVAL_MS || 2000);
export const INSTANCE_ID = process.env.HOSTNAME || os.hostname();

// CPU (millicores, like `kubectl top`) and memory (MB) used by this process since the last call.
export function createProcessSampler() {
  let lastCpu = process.cpuUsage();
  let lastTime = process.hrtime.bigint();
  return () => {
    const cpu = process.cpuUsage(lastCpu);
    const now = process.hrtime.bigint();
    const elapsedMs = Number(now - lastTime) / 1e6;
    lastCpu = process.cpuUsage();
    lastTime = now;
    const cpuMs = (cpu.user + cpu.system) / 1000;
    return {
      cpuMillicores: elapsedMs > 0 ? Math.round((cpuMs / elapsedMs) * 1000) : 0,
      memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
    };
  };
}

// Keeps a bounded sample of latencies for one reporting window and summarizes it.
export function createLatencyWindow(capacity = 5000) {
  let values = [];
  let seen = 0;
  return {
    add(ms) {
      if (!Number.isFinite(ms)) return;
      seen += 1;
      if (values.length < capacity) values.push(ms);
      else {
        // Reservoir sampling keeps the window representative under heavy load.
        const slot = Math.floor(Math.random() * seen);
        if (slot < capacity) values[slot] = ms;
      }
    },
    drain() {
      const sorted = values.sort((a, b) => a - b);
      const count = seen;
      values = [];
      seen = 0;
      if (!sorted.length) return { count: 0, avgMs: null, p95Ms: null, maxMs: null };
      const sum = sorted.reduce((total, value) => total + value, 0);
      return {
        count,
        avgMs: Math.round(sum / sorted.length),
        p95Ms: Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]),
        maxMs: Math.round(sorted[sorted.length - 1]),
      };
    },
  };
}

/**
 * Publishes `collect()` to metrics/<role>/<instance> every STATS_INTERVAL_MS. The MQTT last-will
 * marks the instance offline if it dies without a clean shutdown (e.g. pod killed).
 */
export function startStatsPublisher({ mqttUrl, role, collect }) {
  if (!mqttUrl) return { stop: async () => {} };
  const topic = metricsTopic(role, INSTANCE_ID);
  const offline = JSON.stringify({ role, id: INSTANCE_ID, offline: true });
  const client = mqtt.connect(mqttUrl, {
    protocolVersion: 5,
    will: { topic, payload: Buffer.from(offline), qos: 0, retain: false },
  });
  client.on("error", (error) => console.error(`Stats MQTT error (${role}):`, error.message));

  const timer = setInterval(() => {
    if (!client.connected) return;
    try {
      const snapshot = { role, id: INSTANCE_ID, at: new Date().toISOString(), intervalMs: STATS_INTERVAL_MS, ...collect() };
      client.publish(topic, JSON.stringify(snapshot), { qos: 0 });
    } catch (error) {
      console.error(`Stats collection failed (${role}):`, error.message);
    }
  }, STATS_INTERVAL_MS);
  timer.unref();

  return {
    async stop() {
      clearInterval(timer);
      if (client.connected) await client.publishAsync(topic, offline, { qos: 0 }).catch(() => {});
      await client.endAsync(true);
    },
  };
}
