// Independent simulation service: it represents hypothetical devices. Each device registers
// through manager.js over HTTP, then publishes its readings over its own MQTT connection to the
// broker, where the ingesters pick them up. It does not connect to PostgreSQL.
import { randomUUID } from "node:crypto";
import express from "express";
import mqtt from "mqtt";
import { createProcessSampler, startStatsPublisher } from "./metrics/stats.js";
import { writePrometheusMetrics } from "./metrics/prometheus.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const apiUrl = (process.env.API_URL || "http://api:3000").replace(/\/$/, "");
const simulatorServiceToken = process.env.SIMULATOR_SERVICE_TOKEN ||
  "local-simulator-service-token";
const maxCopies = Number(process.env.MAX_COPIES || 2000);
const registrationConcurrency = Number(process.env.REGISTRATION_CONCURRENCY || 10);
// Simulated devices run inside the cluster, so they use the internal broker address rather than
// the public endpoint the manager hands to external devices.
const mqttUrl = process.env.MQTT_URL;
if (!mqttUrl) throw new Error("MQTT_URL is not configured");
const sensorTypes = new Set(["na", "r", "2d", "i", "s", "b"]);

app.use(express.json({ limit: "64kb" }));

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const generators = {
  na: () => null,
  r: () => Math.round(Math.random() * 10000) / 100,
  "2d": () => ({ x: randomInt(0, 100), y: randomInt(0, 100) }),
  i: () => randomInt(0, 100),
  s: () => ["idle", "active", "error"][randomInt(0, 2)],
  b: () => Math.random() < 0.5,
};

const simulations = new Map();
// Lifetime counters (survive simulations being stopped) for the System dashboard.
const totals = { sent: 0, failed: 0 };
const deviceIdPattern = /^[a-zA-Z0-9_-]{1,100}$/;

function parseRequest(body = {}) {
  const { ownerid, sessionid, config, copies = 1 } = body;

  if (!Number.isSafeInteger(ownerid) || ownerid <= 0 ||
      !Number.isSafeInteger(sessionid) || sessionid <= 0) {
    return { error: "A valid owner and simulation session are required" };
  }
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return { error: "A device config is required" };
  }

  const {
    deviceid,
    devicename,
    positionx,
    positiony,
    updateintervalseconds,
    sensors,
  } = config;

  if (typeof deviceid !== "string" || !deviceIdPattern.test(deviceid)) {
    return { error: "Device ID must be 1-100 letters, digits, '-' or '_'" };
  }
  if (typeof devicename !== "string" || !devicename.trim()) {
    return { error: "Device name is required" };
  }
  if (!Number.isSafeInteger(positionx) || positionx < 0) {
    return { error: "X position must be a non-negative integer" };
  }
  if (!Number.isSafeInteger(positiony) || positiony < 0) {
    return { error: "Y position must be a non-negative integer" };
  }
  if (!Number.isFinite(updateintervalseconds) || updateintervalseconds < 0.1) {
    return { error: "Update interval must be at least 0.1 seconds" };
  }
  if (!Array.isArray(sensors) || sensors.length === 0) {
    return { error: "At least one sensor is required" };
  }

  for (const sensor of sensors) {
    if (!sensor || typeof sensor.sensorname !== "string" || !sensor.sensorname.trim()) {
      return { error: "Every sensor needs a name" };
    }
    if (!sensorTypes.has(sensor.unit)) {
      return { error: `Unknown sensor type for ${sensor.sensorname}` };
    }
    if (sensor.unitname != null && typeof sensor.unitname !== "string") {
      return { error: `Invalid unit name for ${sensor.sensorname}` };
    }
  }
  if (new Set(sensors.map((sensor) => sensor.sensorname.trim())).size !== sensors.length) {
    return { error: "Sensor names must be unique" };
  }
  if (!Number.isInteger(copies) || copies < 1 || copies > maxCopies) {
    return { error: `Copies must be between 1 and ${maxCopies}` };
  }

  const deviceIds = copies === 1
    ? [deviceid]
    : Array.from({ length: copies }, (_, index) => `${deviceid}-${index + 1}`);
  if (!deviceIds.every((id) => deviceIdPattern.test(id))) {
    return { error: "Device ID is too long for that many copies" };
  }

  for (const simulation of simulations.values()) {
    if (simulation.sessionId === sessionid &&
        simulation.deviceIds.some((id) => deviceIds.includes(id))) {
      return { error: `A simulation is already running device ${simulation.config.deviceid}` };
    }
  }

  return {
    ownerId: ownerid,
    sessionId: sessionid,
    deviceIds,
    config: {
      deviceid,
      devicename: devicename.trim(),
      positionx,
      positiony,
      updateintervalseconds,
      sensors: sensors.map(({ sensorname, unit, unitname }) => ({
        sensorname: sensorname.trim(),
        unit,
        unitname: unitname?.trim() || null,
      })),
    },
  };
}

async function managerRequest(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-simulator-token": simulatorServiceToken,
      ...options.headers,
    },
    signal: options.signal || AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || `Manager request failed (${response.status})`);
  }
  return body;
}

async function registerDevice(simulation, deviceId, index) {
  return managerRequest("/api/registerclient", {
    method: "POST",
    body: JSON.stringify({
      ...simulation.config,
      ownerid: simulation.ownerId,
      sessionid: simulation.sessionId,
      deviceid: deviceId,
      devicename: simulation.deviceIds.length === 1
        ? simulation.config.devicename
        : `${simulation.config.devicename} #${index + 1}`,
    }),
  });
}

function runDevice(simulation, deviceId, details) {
  const client = mqtt.connect(mqttUrl, {
    protocolVersion: 5,
    clientId: `sim-${deviceId}-${randomUUID().slice(0, 8)}`,
  });
  const device = { deviceId, client, timers: [] };
  simulation.devices.push(device);
  const intervalMs = simulation.config.updateintervalseconds * 1000;
  client.on("error", (error) => {
    simulation.lastError = `${deviceId}: ${error.message}`;
  });

  // One message per device per interval carrying a reading for every sensor.
  const publishReadings = () => {
    if (simulation.stopped) return;
    const readings = simulation.config.sensors.map((sensor) => ({
      sensorname: sensor.sensorname,
      event_id: randomUUID(),
      recorded_at: new Date().toISOString(),
      value: generators[sensor.unit](),
    }));
    // The callback fires once the broker acknowledges the message (QoS 1).
    client.publish(details.topic, JSON.stringify({ readings }), { qos: details.qos ?? 1 }, (error) => {
      if (error) {
        simulation.failed += readings.length;
        totals.failed += readings.length;
        simulation.lastError = `${deviceId}: ${error.message}`;
      } else {
        simulation.sent += readings.length;
        totals.sent += readings.length;
      }
    });
  };

  client.once("connect", () => {
    if (simulation.stopped) return;
    // Stagger first readings to avoid a burst when many devices start together.
    device.timers.push(setTimeout(() => {
      publishReadings();
      device.timers.push(setInterval(publishReadings, intervalMs));
    }, Math.random() * intervalMs));
  });
}

async function startSimulation(simulation) {
  let next = 0;

  async function registrationWorker() {
    while (!simulation.stopped && next < simulation.deviceIds.length) {
      const index = next++;
      const deviceId = simulation.deviceIds[index];
      // Skip devices that were deleted before they finished registering.
      if (simulation.removed.has(deviceId)) continue;
      try {
        const registration = await registerDevice(simulation, deviceId, index);
        if (simulation.stopped) return;
        if (simulation.removed.has(deviceId)) continue;
        if (!registration.mqtt?.topic) throw new Error("Registration did not return MQTT details");
        runDevice(simulation, deviceId, registration.mqtt);
        simulation.registered += 1;
      } catch (error) {
        simulation.failedRegistrations += 1;
        simulation.lastError = `${deviceId}: ${error.message}`;
      }
    }
  }

  const workers = Math.min(registrationConcurrency, simulation.deviceIds.length);
  await Promise.all(Array.from({ length: workers }, registrationWorker));
}

function stopSimulation(simulation) {
  simulation.stopped = true;
  for (const device of simulation.devices) {
    device.timers.forEach(clearTimeout);
    device.client.end();
  }
  simulation.devices = [];
}

function summarize(simulation) {
  const activeCopies = simulation.deviceIds.length - simulation.removed.size;
  const pending = Math.max(0, activeCopies - simulation.registered - simulation.failedRegistrations);
  const status = simulation.stopped ? "stopped"
    : pending > 0 ? "starting"
      : simulation.registered === 0 ? "failed" : "running";

  return {
    id: simulation.id,
    sessionId: simulation.sessionId,
    status,
    config: simulation.config,
    copies: activeCopies,
    registered: simulation.registered,
    failedRegistrations: simulation.failedRegistrations,
    sent: simulation.sent,
    failed: simulation.failed,
    targetRate: Math.round(
      simulation.registered * simulation.config.sensors.length /
      simulation.config.updateintervalseconds * 100
    ) / 100,
    startedAt: simulation.startedAt,
    lastError: simulation.lastError,
  };
}

function requireManager(req, res, next) {
  if (req.get("x-simulator-token") !== simulatorServiceToken) {
    return res.status(401).json({ error: "Manager service authentication required" });
  }
  next();
}

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.get("/simulations", requireManager, (req, res) => {
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  const owned = [...simulations.values()].filter(
    (simulation) => simulation.ownerId === ownerId && simulation.sessionId === sessionId
  );
  res.json(owned.map(summarize));
});

app.post("/simulations", requireManager, (req, res) => {
  const parsed = parseRequest(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const simulation = {
    id: randomUUID(),
    ...parsed,
    devices: [],
    removed: new Set(),
    registered: 0,
    failedRegistrations: 0,
    sent: 0,
    failed: 0,
    stopped: false,
    lastError: null,
    startedAt: new Date().toISOString(),
  };

  simulations.set(simulation.id, simulation);
  startSimulation(simulation).catch((error) => {
    simulation.lastError = error.message;
  });
  res.status(201).json(summarize(simulation));
});

// Stops every simulation in a session (used when all of the session's devices are deleted).
app.delete("/simulations", requireManager, (req, res) => {
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  let stopped = 0;
  for (const simulation of [...simulations.values()]) {
    if (simulation.ownerId === ownerId && simulation.sessionId === sessionId) {
      stopSimulation(simulation);
      simulations.delete(simulation.id);
      stopped += 1;
    }
  }
  res.json({ stopped });
});

// Stops a single simulated device (used when that device is deleted). Its simulation ends
// once no devices are left in it.
app.delete("/simulations/devices/:deviceid", requireManager, (req, res) => {
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  const { deviceid } = req.params;
  let found = false;
  for (const simulation of [...simulations.values()]) {
    if (simulation.ownerId !== ownerId || simulation.sessionId !== sessionId ||
        !simulation.deviceIds.includes(deviceid) || simulation.removed.has(deviceid)) continue;
    found = true;
    simulation.removed.add(deviceid);
    const index = simulation.devices.findIndex((device) => device.deviceId === deviceid);
    if (index !== -1) {
      const [device] = simulation.devices.splice(index, 1);
      device.timers.forEach(clearTimeout);
      device.client.end();
      simulation.registered -= 1;
    }
    if (simulation.removed.size >= simulation.deviceIds.length) {
      stopSimulation(simulation);
      simulations.delete(simulation.id);
    }
  }
  res.json({ stopped: found });
});

app.delete("/simulations/:id", requireManager, (req, res) => {
  const simulation = simulations.get(req.params.id);
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  if (!simulation || simulation.ownerId !== ownerId || simulation.sessionId !== sessionId) {
    return res.status(404).json({ error: "Simulation not found" });
  }

  stopSimulation(simulation);
  simulations.delete(simulation.id);
  res.status(204).end();
});

const sampleProcess = createProcessSampler();
let previousTotals = { ...totals, at: Date.now() };
const statsPublisher = startStatsPublisher({
  mqttUrl,
  role: "simulator",
  collect() {
    const now = Date.now();
    const seconds = Math.max((now - previousTotals.at) / 1000, 0.001);
    const running = [...simulations.values()].filter((simulation) => !simulation.stopped);
    const snapshot = {
      activeSimulations: running.length,
      devices: running.reduce((total, simulation) => total + simulation.registered, 0),
      targetReadingsPerSec: Math.round(running.reduce((total, simulation) =>
        total + simulation.registered * simulation.config.sensors.length / simulation.config.updateintervalseconds, 0)),
      sentPerSec: Math.round((totals.sent - previousTotals.sent) / seconds),
      failedPerSec: Math.round((totals.failed - previousTotals.failed) / seconds),
      ...sampleProcess(),
    };
    previousTotals = { ...totals, at: now };
    return snapshot;
  },
});

app.get("/metrics/prometheus", (_req, res) => writePrometheusMetrics(res, [
  ["ece1779_simulator_sent_total", "counter", totals.sent],
  ["ece1779_simulator_failed_total", "counter", totals.failed],
]));

const server = app.listen(port, () => console.log(`Simulator listening on port ${port}`));

function shutdown(signal) {
  console.log(`${signal} received; shutting down simulator`);
  simulations.forEach(stopSimulation);
  statsPublisher.stop().finally(() => server.close(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10000).unref();
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
