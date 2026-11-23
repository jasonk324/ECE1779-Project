// Aggregates the live stats every service publishes on metrics/<role>/<id> into one snapshot for
// the System dashboard (GET /api/system). Each manager replica subscribes to all stats, so any
// replica can serve the full view. Also measures this manager's own HTTP API (RED: rate, errors,
// duration) and samples PostgreSQL.
import mqtt from "mqtt";
import { METRICS_SUBSCRIPTION } from "../mqtt/mqtt.js";
import {
  STATS_INTERVAL_MS,
  createLatencyWindow,
  createProcessSampler,
  startStatsPublisher,
} from "./stats.js";

const HISTORY_POINTS = 150;            // 5 minutes at the default 2 s interval
const STALE_AFTER_MS = STATS_INTERVAL_MS * 3;
const DB_SAMPLE_MS = 5000;

const sum = (items, key) => items.reduce((total, item) => total + (Number(item[key]) || 0), 0);
const round1 = (value) => Math.round(value * 10) / 10;

export function createSystemMonitor({ pool, mqttUrl, getWebSocketClients = () => 0 }) {
  const instances = new Map();
  const history = [];
  let database = null;

  // --- This manager's own API metrics -------------------------------------------------------
  const api = { requests: 0, errors: 0 };
  const apiLatency = createLatencyWindow();
  let previousApi = { ...api, at: Date.now() };

  function middleware(req, res, next) {
    if (!req.path.startsWith("/api/") || req.path === "/api/system") return next();
    const started = process.hrtime.bigint();
    res.on("finish", () => {
      api.requests += 1;
      if (res.statusCode >= 500) api.errors += 1;
      apiLatency.add(Number(process.hrtime.bigint() - started) / 1e6);
    });
    next();
  }

  const sampleProcess = createProcessSampler();
  const publisher = startStatsPublisher({
    mqttUrl,
    role: "manager",
    collect() {
      const now = Date.now();
      const seconds = Math.max((now - previousApi.at) / 1000, 0.001);
      const snapshot = {
        requestsPerSec: round1((api.requests - previousApi.requests) / seconds),
        errorsPerSec: round1((api.errors - previousApi.errors) / seconds),
        latency: apiLatency.drain(),
        websocketClients: getWebSocketClients(),
        ...sampleProcess(),
      };
      previousApi = { ...api, at: now };
      return snapshot;
    },
  });

  // --- Collect every service's stats ---------------------------------------------------------
  const subscriber = mqttUrl ? mqtt.connect(mqttUrl, { protocolVersion: 5 }) : null;
  if (subscriber) {
    subscriber.on("error", (error) => console.error("System monitor MQTT error:", error.message));
    subscriber.on("connect", () => subscriber.subscribe(METRICS_SUBSCRIPTION, { qos: 0 }));
    subscriber.on("message", (_topic, payload) => {
      try {
        const snapshot = JSON.parse(payload.toString());
        const key = `${snapshot.role}/${snapshot.id}`;
        if (snapshot.offline) instances.delete(key);
        else instances.set(key, { ...snapshot, receivedAt: Date.now() });
      } catch {
        // Ignore malformed stats.
      }
    });
  }

  function live(role) {
    const cutoff = Date.now() - STALE_AFTER_MS;
    const result = [];
    for (const [key, snapshot] of instances) {
      if (snapshot.receivedAt < cutoff) instances.delete(key);
      else if (snapshot.role === role) result.push(snapshot);
    }
    return result.sort((a, b) => a.id.localeCompare(b.id));
  }

  function aggregate() {
    const ingesters = live("ingester");
    const managers = live("manager");
    const simulators = live("simulator");
    const latencyCount = ingesters.reduce((total, item) => total + (item.latency?.count || 0), 0);
    const weightedLatency = ingesters.reduce(
      (total, item) => total + (item.latency?.avgMs ?? 0) * (item.latency?.count || 0), 0,
    );
    const p95s = ingesters.map((item) => item.latency?.p95Ms).filter((value) => value != null);
    const apiP95s = managers.map((item) => item.latency?.p95Ms).filter((value) => value != null);
    return {
      time: new Date().toISOString(),
      readingsPerSec: round1(sum(ingesters, "readingsPerSec")),
      messagesPerSec: round1(sum(ingesters, "messagesPerSec")),
      errorsPerSec: round1(sum(ingesters, "rejectedPerSec") + sum(managers, "errorsPerSec")),
      retriesPerSec: round1(sum(ingesters, "retriesPerSec")),
      ingesters: ingesters.length,
      latencyAvgMs: latencyCount ? Math.round(weightedLatency / latencyCount) : null,
      latencyP95Ms: p95s.length ? Math.max(...p95s) : null,
      apiRequestsPerSec: round1(sum(managers, "requestsPerSec")),
      apiP95Ms: apiP95s.length ? Math.max(...apiP95s) : null,
      targetReadingsPerSec: round1(sum(simulators, "targetReadingsPerSec")),
    };
  }

  const historyTimer = setInterval(() => {
    history.push(aggregate());
    if (history.length > HISTORY_POINTS) history.shift();
  }, STATS_INTERVAL_MS);
  historyTimer.unref();

  async function sampleDatabase() {
    try {
      const { rows: [row] } = await pool.query(
        `SELECT
           (SELECT n_live_tup FROM pg_stat_user_tables WHERE relname = 'sensor_readings') AS readings,
           (SELECT count(*) FROM devices) AS devices,
           pg_database_size(current_database()) AS bytes,
           (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS connections`,
      );
      database = {
        readings: Number(row.readings || 0),
        devices: Number(row.devices),
        sizeMB: Math.round(Number(row.bytes) / 1024 / 1024),
        connections: Number(row.connections),
        sampledAt: new Date().toISOString(),
        healthy: true,
      };
    } catch (error) {
      database = { ...(database || {}), healthy: false, error: error.message, sampledAt: new Date().toISOString() };
    }
  }
  sampleDatabase();
  const dbTimer = setInterval(sampleDatabase, DB_SAMPLE_MS);
  dbTimer.unref();

  function snapshot() {
    const ingesters = live("ingester");
    const totalReadingsPerSec = sum(ingesters, "readingsPerSec");
    return {
      generatedAt: new Date().toISOString(),
      intervalMs: STATS_INTERVAL_MS,
      current: history.at(-1) || aggregate(),
      history,
      ingesters: ingesters.map((item) => ({
        ...item,
        sharePercent: totalReadingsPerSec > 0 ? Math.round((item.readingsPerSec / totalReadingsPerSec) * 100) : null,
      })),
      managers: live("manager"),
      simulators: live("simulator"),
      database,
    };
  }

  return {
    middleware,
    snapshot,
    prometheusSamples() {
      return [
        ["ece1779_api_requests_total", "counter", api.requests],
        ["ece1779_api_errors_total", "counter", api.errors],
        ["ece1779_api_websocket_clients", "gauge", getWebSocketClients()],
      ];
    },
    async close() {
      clearInterval(historyTimer);
      clearInterval(dbTimer);
      await publisher.stop();
      if (subscriber) await subscriber.endAsync(true);
    },
  };
}
