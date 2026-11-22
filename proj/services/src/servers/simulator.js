
// Runs virtual devices from a device config. Each virtual device goes through the same path as a real one:
// register via the API (which does the MQTT handshake), then publish telemetry over its own MQTT connection.
import { randomUUID } from "node:crypto";
import express from "express";
import mqtt from "mqtt";
import { deviceIdPattern } from "../helpers/mqttmanager.js";

const port = Number(process.env.PORT || 4000);
const apiUrl = process.env.API_URL || "http://api:3000";
const simulatorServiceToken = process.env.SIMULATOR_SERVICE_TOKEN || "local-simulator-service-token";
// Devices inside the cluster use the internal broker address, not the public one the API hands out.
const mqttUrl = process.env.MQTT_URL;
const maxCopies = Number(process.env.MAX_COPIES || 2000);
const registrationConcurrency = Number(process.env.REGISTRATION_CONCURRENCY || 10);
const sensorTypes = new Set(["na", "r", "2d", "i", "s", "b"]);
if (!mqttUrl) throw new Error("MQTT_URL is not configured");

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const generators = {
  na: () => null,
  r: () => Math.round(Math.random() * 10000) / 100,
  "2d": () => ({ x: randomInt(0, 100), y: randomInt(0, 100) }),
  i: () => randomInt(0, 100),
  s: () => ["idle", "moving", "error"][randomInt(0, 2)],
  b: () => Math.random() < 0.5,
};

/** @type {Map<string, object>} */
const simulations = new Map();

function parseRequest(body) {
  const { ownerid, sessionid, config, copies = 1 } = body ?? {};

  if (!Number.isSafeInteger(ownerid) || ownerid <= 0 ||
      !Number.isSafeInteger(sessionid) || sessionid <= 0)
    return { error: "A valid owner and simulation session are required" };
  if (!config || typeof config !== "object")
    return { error: "A device config is required" };

  const {
    deviceid,
    devicename,
    ismobile,
    positionx,
    positiony,
    updateintervalseconds,
    sensors,
  } = config;

  if (typeof deviceid !== "string" || !deviceIdPattern.test(deviceid))
    return { error: "Device ID must be 1-100 letters, digits, '-' or '_'" };
  if (typeof devicename !== "string" || !devicename.trim())
    return { error: "Device name is required" };

  // Changed to support static and mobile devices with an initial grid position.
  if (typeof ismobile !== "boolean")
    return { error: "Device type must be either static or mobile" };
  if (!Number.isInteger(positionx) || positionx < 0)
    return { error: "X position must be a non-negative integer" };
  if (!Number.isInteger(positiony) || positiony < 0)
    return { error: "Y position must be a non-negative integer" };

  if (!Number.isFinite(updateintervalseconds) || updateintervalseconds < 0.1)
    return { error: "Update interval must be at least 0.1 seconds" };
  if (!Array.isArray(sensors) || !sensors.length)
    return { error: "At least one sensor is required" };

  for (const sensor of sensors) {
    if (!sensor || typeof sensor.sensorname !== "string" || !sensor.sensorname.trim())
      return { error: "Every sensor needs a name" };
    if (!sensorTypes.has(sensor.unit))
      return { error: `Unknown sensor type for ${sensor.sensorname}` };
    if (sensor.unitname != null && typeof sensor.unitname !== "string")
      return { error: `Invalid unit name for ${sensor.sensorname}` };
  }

  if (new Set(sensors.map((sensor) => sensor.sensorname)).size !== sensors.length)
    return { error: "Sensor names must be unique" };
  if (!Number.isInteger(copies) || copies < 1 || copies > maxCopies)
    return { error: `Copies must be between 1 and ${maxCopies}` };

  const deviceIds = copies === 1
    ? [deviceid]
    : Array.from({ length: copies }, (_, index) => `${deviceid}-${index + 1}`);

  if (!deviceIds.every((id) => deviceIdPattern.test(id)))
    return { error: "Device ID is too long for that many copies" };

  for (const sim of simulations.values()) {
    if (sim.sessionId === sessionid && sim.deviceIds.some((id) => deviceIds.includes(id)))
      return { error: `A simulation is already running device ${sim.config.deviceid}` };
  }

  return {
    ownerId: ownerid,
    sessionId: sessionid,
    deviceIds,
    config: {
      deviceid,
      devicename: devicename.trim(),
      ismobile,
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

async function registerDevice(sim, deviceId, index) {
  const response = await fetch(`${apiUrl}/api/registerclient`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-simulator-token": simulatorServiceToken,
    },
    body: JSON.stringify({
      ...sim.config,
      ownerid: sim.ownerId,
      sessionid: sim.sessionId,
      deviceid: deviceId,
      devicename: sim.deviceIds.length === 1
        ? sim.config.devicename
        : `${sim.config.devicename} #${index + 1}`,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Registration failed (${response.status})`);
  return body.mqtt;
}

function runDevice(sim, deviceId, details) {
  const client = mqtt.connect(mqttUrl, {
    protocolVersion: 5,
    clientId: `sim-${deviceId}-${randomUUID().slice(0, 8)}`,
  });
  const device = { client, timers: [] };
  sim.devices.push(device);
  client.on("error", (error) => { sim.lastError = error.message; });

  const publishReadings = () => {
    for (const sensor of sim.config.sensors) {
      const payload = JSON.stringify({
        sensorname: sensor.sensorname,
        event_id: randomUUID(),
        recorded_at: new Date().toISOString(),
        value: generators[sensor.unit](),
      });

      client.publish(details.topic, payload, { qos: details.qos ?? 1 }, (error) => {
        if (error) {
          sim.failed += 1;
          sim.lastError = error.message;
        } else {
          sim.sent += 1;
        }
      });
    }
  };

  client.once("connect", () => {
    if (sim.stopped) return;
    // Spread devices across the interval so they don't all publish at the same instant.
    const intervalMs = sim.config.updateintervalseconds * 1000;
    device.timers.push(setTimeout(() => {
      if (sim.stopped) return;
      publishReadings();
      device.timers.push(setInterval(publishReadings, intervalMs));
    }, Math.random() * intervalMs));
  });
}

async function startSimulation(sim) {
  let next = 0;

  async function worker() {
    while (!sim.stopped && next < sim.deviceIds.length) {
      const index = next++;
      const deviceId = sim.deviceIds[index];

      try {
        const details = await registerDevice(sim, deviceId, index);
        if (sim.stopped) return;
        runDevice(sim, deviceId, details);
        sim.registered += 1;
      } catch (error) {
        sim.failedRegistrations += 1;
        sim.lastError = `${deviceId}: ${error.message}`;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(registrationConcurrency, sim.deviceIds.length) }, worker)
  );
}

function stopSimulation(sim) {
  sim.stopped = true;

  for (const device of sim.devices) {
    device.timers.forEach((timer) => clearTimeout(timer));
    device.client.end(true);
  }

  sim.devices = [];
}

function summarize(sim) {
  const pending = sim.deviceIds.length - sim.registered - sim.failedRegistrations;
  const status = sim.stopped ? "stopped"
    : pending > 0 ? "starting"
      : sim.registered === 0 ? "failed" : "running";

  return {
    id: sim.id,
    sessionId: sim.sessionId,
    status,
    config: sim.config,
    copies: sim.deviceIds.length,
    registered: sim.registered,
    failedRegistrations: sim.failedRegistrations,
    sent: sim.sent,
    failed: sim.failed,
    targetRate: Math.round(
      sim.registered * sim.config.sensors.length / sim.config.updateintervalseconds * 100
    ) / 100,
    startedAt: sim.startedAt,
    lastError: sim.lastError,
  };
}

const app = express();
app.use(express.json({ limit: "64kb" }));

function requireManager(req, res, next) {
  if (req.get("x-simulator-token") !== simulatorServiceToken) {
    return res.status(401).json({ error: "Manager service authentication required" });
  }
  next();
}

app.get("/simulations", requireManager, (req, res) => {
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  const owned = [...simulations.values()].filter(
    (sim) => sim.ownerId === ownerId && sim.sessionId === sessionId
  );
  res.json(owned.map(summarize));
});

app.post("/simulations", requireManager, (req, res) => {
  const parsed = parseRequest(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const sim = {
    id: randomUUID(),
    ...parsed,
    devices: [],
    registered: 0,
    failedRegistrations: 0,
    sent: 0,
    failed: 0,
    stopped: false,
    lastError: null,
    startedAt: new Date().toISOString(),
  };

  simulations.set(sim.id, sim);
  startSimulation(sim).catch((error) => { sim.lastError = error.message; });
  res.status(201).json(summarize(sim));
});

app.delete("/simulations/:id", requireManager, (req, res) => {
  const sim = simulations.get(req.params.id);
  const ownerId = Number(req.query.ownerid);
  const sessionId = Number(req.query.sessionid);
  if (!sim || sim.ownerId !== ownerId || sim.sessionId !== sessionId) {
    return res.status(404).json({ error: "Simulation not found" });
  }

  stopSimulation(sim);
  simulations.delete(sim.id);
  res.status(204).end();
});

const server = app.listen(port, () => console.log(`Simulator listening on port ${port}`));

process.on("SIGTERM", () => {
  simulations.forEach(stopSimulation);
  server.close(() => process.exit(0));
});
