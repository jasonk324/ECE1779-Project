import { Router } from "express";
import { initializeDevice } from "../mqtt/mqtt.js";
import { registerDevice } from "../services/deviceService.js";
import { storeDeviceReadings } from "../services/telemetryService.js";
import { resolveSession } from "../services/sessionService.js";
import { simulatorRequest } from "../services/simulatorClient.js";
import { DEVICE_ID_PATTERN, parseSessionId } from "../services/validation.js";

export function createDevicesRouter({ pool, requireAuth, broadcastToUser }) {
  const router = Router();

  // Device registration for an authenticated external device client.
  router.post("/register", requireAuth, async (req, res) => {
    const sessionId = parseSessionId(req.body.sessionid);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const result = await registerDevice(pool, {
      ownerId: req.user.id,
      sessionId: session.id,
      data: req.body,
    });
    if (result.status >= 400) return res.status(result.status).json(result.body);

    const { ownerId, ...body } = result.body;
    broadcastToUser(ownerId, {
      type: "device_registered",
      sessionid: body.sessionid,
      device: body.device,
    });

    let mqtt;
    try {
      mqtt = await initializeDevice(body.sessionid, body.deviceid);
    } catch (error) {
      console.error("MQTT initialization failed:", error.message);
      return res.status(503).json({ error: "Telemetry unavailable. Retry registration." });
    }

    res.status(201).json({ deviceid: body.deviceid, sessionid: body.sessionid, mqtt });
  });

  router.get("/", requireAuth, async (req, res) => {
    const sessionId = parseSessionId(req.query.sessionid);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const { rows } = await pool.query(
      `SELECT
         d.config_device_id AS deviceid,
         d.name AS devicename,
         d.session_id AS sessionid,
         d.position_x AS positionx,
         d.position_y AS positiony,
         d.update_interval_seconds AS updateintervalseconds,
         u.username,
         COALESCE(
           json_agg(
             json_build_object(
               'sensorname', s.name,
               'unit', s.data_type,
               'unitname', s.unit_name,
               'value', latest.value,
               'recorded_at', latest.recorded_at
             ) ORDER BY s.name
           ) FILTER (WHERE s.id IS NOT NULL),
           '[]'
         ) AS sensors
       FROM devices d
       JOIN sessions se ON se.id = d.session_id
       JOIN users u ON u.id = se.user_id
       LEFT JOIN sensor_info s ON s.device_id = d.id
       LEFT JOIN LATERAL (
         SELECT value, recorded_at
         FROM sensor_readings r
         WHERE r.sensor_id = s.id
         ORDER BY recorded_at DESC
         LIMIT 1
       ) latest ON true
       WHERE d.session_id = $1
       GROUP BY d.id, u.username
       ORDER BY d.config_device_id`,
      [session.id]
    );

    res.json(rows);
  });

  // Same URL as the existing GET readings endpoint, but POST is used by HTTP devices.
  router.post("/:deviceid/readings", requireAuth, async (req, res) => {
    const { deviceid } = req.params;
    if (!DEVICE_ID_PATTERN.test(deviceid)) {
      return res.status(400).json({ error: "Invalid device ID" });
    }

    const rawSessionId = req.query.sessionid ?? req.body.sessionid;
    const sessionId = parseSessionId(rawSessionId);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const result = await storeDeviceReadings(pool, {
      deviceId: deviceid,
      sessionId: session.id,
      userId: req.user.id,
      readings: req.body.readings,
    });

    for (const event of result.events) {
      broadcastToUser(event.userId, event.message);
    }
    res.status(result.status).json(result.body);
  });

  router.get("/:deviceid/readings", requireAuth, async (req, res) => {
    const { deviceid } = req.params;
    if (!DEVICE_ID_PATTERN.test(deviceid)) {
      return res.status(400).json({ error: "Invalid device ID" });
    }

    const sessionId = parseSessionId(req.query.sessionid);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 1000);
    const sensor = typeof req.query.sensor === "string" ? req.query.sensor : null;
    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const { rows: [device] } = await pool.query(
      `SELECT id FROM devices
       WHERE config_device_id = $1 AND session_id = $2`,
      [deviceid, session.id]
    );
    if (!device) return res.status(404).json({ error: "Device not found" });

    const { rows } = await pool.query(
      `SELECT
         s.name AS sensorname,
         r.event_id,
         r.recorded_at,
         r.value
       FROM sensor_readings r
       JOIN sensor_info s ON s.id = r.sensor_id
       WHERE s.device_id = $1
         AND ($2::text IS NULL OR s.name = $2)
       ORDER BY r.recorded_at DESC
       LIMIT $3`,
      [device.id, sensor, limit]
    );
    res.json(rows);
  });

  // Delete one device. Its sensors and readings are removed by the database's ON DELETE CASCADE.
  // If the device belongs to a running simulation, it is stopped first so it stops publishing.
  router.delete("/:deviceid", requireAuth, async (req, res) => {
    const { deviceid } = req.params;
    if (!DEVICE_ID_PATTERN.test(deviceid)) {
      return res.status(400).json({ error: "Invalid device ID" });
    }
    const sessionId = parseSessionId(req.query.sessionid);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }
    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    try {
      await simulatorRequest(`/simulations/devices/${encodeURIComponent(deviceid)}`, {
        method: "DELETE", ownerId: req.user.id, sessionId: session.id,
      });
    } catch (error) {
      console.error("Could not stop simulated device before deleting:", error.message);
    }

    const { rowCount } = await pool.query(
      "DELETE FROM devices WHERE config_device_id = $1 AND session_id = $2",
      [deviceid, session.id]
    );
    if (!rowCount) return res.status(404).json({ error: "Device not found" });

    broadcastToUser(req.user.id, { type: "device_deleted", sessionid: session.id, deviceid });
    res.status(204).end();
  });

  // Delete every device in the session, stopping the session's simulations first.
  router.delete("/", requireAuth, async (req, res) => {
    const sessionId = parseSessionId(req.query.sessionid);
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }
    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    let stoppedSimulations = 0;
    try {
      ({ stopped: stoppedSimulations } = await simulatorRequest("/simulations", {
        method: "DELETE", ownerId: req.user.id, sessionId: session.id,
      }));
    } catch (error) {
      console.error("Could not stop simulations before deleting devices:", error.message);
    }

    const { rowCount } = await pool.query("DELETE FROM devices WHERE session_id = $1", [session.id]);
    broadcastToUser(req.user.id, { type: "devices_cleared", sessionid: session.id });
    res.json({ deleted: rowCount, stoppedSimulations });
  });

  return router;
}
