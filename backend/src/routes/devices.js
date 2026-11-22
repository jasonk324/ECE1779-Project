import { Router } from "express";
import { initializeDevice } from "../mqtt/mqtt.js";
import { registerDevice } from "../services/deviceService.js";
import { storeDeviceReadings } from "../services/telemetryService.js";
import { resolveSession } from "../services/sessionService.js";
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
         d.is_mobile AS ismobile,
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

  router.patch("/:deviceid/position", requireAuth, async (req, res) => {
    const { deviceid } = req.params;
    const { positionx, positiony } = req.body;
    const sessionId = parseSessionId(req.query.sessionid);

    if (!DEVICE_ID_PATTERN.test(deviceid)) {
      return res.status(400).json({ error: "Invalid device ID" });
    }
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }
    if (!Number.isSafeInteger(positionx) || positionx < 0 ||
        !Number.isSafeInteger(positiony) || positiony < 0) {
      return res.status(400).json({ error: "Invalid device coordinates" });
    }

    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const db = await pool.connect();
    let movement;
    try {
      await db.query("BEGIN");
      const { rows: [device] } = await db.query(
        `SELECT id, is_mobile, position_x, position_y
         FROM devices
         WHERE config_device_id = $1 AND session_id = $2
         FOR UPDATE`,
        [deviceid, session.id]
      );

      if (!device) {
        await db.query("ROLLBACK");
        return res.status(404).json({ error: "Device not found" });
      }
      if (!device.is_mobile) {
        await db.query("ROLLBACK");
        return res.status(403).json({ error: "Static devices cannot be moved" });
      }
      if (device.position_x === positionx && device.position_y === positiony) {
        await db.query("ROLLBACK");
        return res.json({
          deviceid, sessionid: session.id, positionx, positiony, moved: false,
        });
      }

      await db.query(
        "UPDATE devices SET position_x = $1, position_y = $2 WHERE id = $3",
        [positionx, positiony, device.id]
      );
      const { rows: [history] } = await db.query(
        `INSERT INTO movement_history (
           device_id, previous_x, previous_y, new_x, new_y
         ) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, moved_at`,
        [device.id, device.position_x, device.position_y, positionx, positiony]
      );
      await db.query("COMMIT");

      movement = {
        type: "device_moved",
        deviceid,
        sessionid: session.id,
        previousx: device.position_x,
        previousy: device.position_y,
        positionx,
        positiony,
        movedAt: history.moved_at,
      };
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }

    broadcastToUser(req.user.id, movement);
    res.json(movement);
  });

  router.get("/:deviceid/movements", requireAuth, async (req, res) => {
    const { deviceid } = req.params;
    const sessionId = parseSessionId(req.query.sessionid);
    if (!DEVICE_ID_PATTERN.test(deviceid)) {
      return res.status(400).json({ error: "Invalid device ID" });
    }
    if (Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 1000);
    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const { rows } = await pool.query(
      `SELECT
         mh.id,
         mh.previous_x AS previousx,
         mh.previous_y AS previousy,
         mh.new_x AS newx,
         mh.new_y AS newy,
         mh.moved_at AS movedat
       FROM movement_history mh
       JOIN devices d ON d.id = mh.device_id
       WHERE d.config_device_id = $1
         AND d.session_id = $2
       ORDER BY mh.moved_at DESC
       LIMIT $3`,
      [deviceid, session.id, limit]
    );
    res.json(rows);
  });

  return router;
}
