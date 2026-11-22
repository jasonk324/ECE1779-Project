import { Router } from "express";
import { initializeDevice } from "../mqtt/mqtt.js";
import { registerDevice } from "../services/deviceService.js";
import { storeDeviceReadings } from "../services/telemetryService.js";
import { requireSimulatorService } from "../middleware/auth.js";

export function createInternalRouter({ pool, broadcastToUser }) {
  const router = Router();
  // Internal endpoints are protected by the shared simulator service token.
  // Internal registration used only by simulator.js.
  router.post("/registerclient", requireSimulatorService, async (req, res) => {
    const result = await registerDevice(pool, {
      ownerId: req.body.ownerid,
      sessionId: req.body.sessionid,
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

    res.status(200).json({ deviceid: body.deviceid, sessionid: body.sessionid, mqtt });
  });

  // HTTP fallback for telemetry. The simulator now publishes over MQTT to the ingesters instead.
  router.post("/internal/devices/:deviceid/readings", requireSimulatorService, async (req, res) => {
    const sessionId = Number(req.body.sessionid);
    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({ error: "Invalid session ID" });
    }

    const result = await storeDeviceReadings(pool, {
      deviceId: req.params.deviceid,
      sessionId,
      readings: req.body.readings,
    });

    for (const event of result.events) {
      broadcastToUser(event.userId, event.message);
    }
    res.status(result.status).json(result.body);
  });

  return router;
}
