import { Router } from "express";
import { resolveSession } from "../services/sessionService.js";
import { parseSessionId } from "../services/validation.js";

export function createSimulationsRouter({ pool, requireAuth }) {
  const router = Router();
  const simulatorUrl = process.env.SIMULATOR_URL || "http://simulator:4000";

  router.use(requireAuth);

  async function forward(req, res) {
    const rawSessionId = req.method === "POST" ? req.body.sessionid : req.query.sessionid;
    const sessionId = parseSessionId(rawSessionId);
    if (!sessionId || Number.isNaN(sessionId)) {
      return res.status(400).json({ error: "A valid session ID is required" });
    }

    const session = await resolveSession(pool, req.user.id, sessionId);
    if (!session) return res.status(404).json({ error: "Session not found" });

    const target = new URL(req.originalUrl.replace(/^\/api/, ""), simulatorUrl);
    target.searchParams.set("ownerid", String(req.user.id));
    target.searchParams.set("sessionid", String(session.id));

    const body = req.method === "POST"
      ? { ...req.body, ownerid: req.user.id, sessionid: session.id }
      : undefined;

    const response = await fetch(target, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        "x-simulator-token": process.env.SIMULATOR_SERVICE_TOKEN || "local-simulator-service-token",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });

    if (response.status === 204) return res.status(204).end();
    const responseBody = await response.json().catch(() => ({}));
    res.status(response.status).json(responseBody);
  }

  router.get("/", async (req, res) => forward(req, res));
  router.post("/", async (req, res) => forward(req, res));
  router.delete("/:id", async (req, res) => forward(req, res));

  return router;
}
