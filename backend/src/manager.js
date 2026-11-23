import express from "express";
import cors from "cors";
import http from "node:http";
import { WebSocketServer } from "ws";
import pool from "./db/pool.js";
import { AUTH_COOKIE, createRequireAuth, getCookie, hashToken } from "./middleware/auth.js";
import { createAuthRouter } from "./routes/auth.js";
import { createSessionsRouter } from "./routes/sessions.js";
import { createDevicesRouter } from "./routes/devices.js";
import { createInternalRouter } from "./routes/internal.js";
import { createSimulationsRouter } from "./routes/simulations.js";
import { createLiveEvents } from "./mqtt/liveEvents.js";
import { createSystemMonitor } from "./metrics/systemMonitor.js";
import { writePrometheusMetrics } from "./metrics/prometheus.js";

const app = express();
const server = http.createServer(app);
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ||
  "http://localhost:8080,http://localhost:5173,http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const requireAuth = createRequireAuth(pool);
const retentionAdminId = process.env.RETENTION_ADMIN_USER_ID;
const canUpdateRetention = (req) => String(req.user.id) === retentionAdminId;
const validRetentionHours = (hours) => Number.isInteger(hours) && hours >= 1 && hours <= 400;
const defaultRetentionHours = Number(process.env.RETENTION_HOURS ?? 24);
if (!validRetentionHours(defaultRetentionHours)) {
  throw new Error("RETENTION_HOURS must be a whole number from 1 to 400");
}

app.disable("x-powered-by");
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "256kb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  req.body ??= {};

  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) {
    return res.status(400).json({ error: "A JSON object body is required" });
  }

  const origin = req.headers.origin;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const forwardedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const requestOrigin = forwardedHost
    ? `${forwardedProto || (req.socket.encrypted ? "https" : "http")}://${forwardedHost}`
    : null;
  if (origin && !allowedOrigins.includes(origin) && origin !== requestOrigin) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  next();
});

// Live System dashboard: aggregates stats from every service and measures this API.
const systemMonitor = createSystemMonitor({
  pool,
  mqttUrl: process.env.MQTT_URL,
  getWebSocketClients: () => sockets.clients.size,
});
app.use(systemMonitor.middleware);
app.get("/metrics/prometheus", (_req, res) => writePrometheusMetrics(res, systemMonitor.prometheusSamples()));

// Lightweight endpoint retained for compatibility with existing local checks.
app.get("/api/click", (_req, res) => res.json({ message: "Hello from the API" }));

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok" });
});

function broadcastToUser(userId, message) {
  if (!Number.isSafeInteger(Number(userId))) return;
  const serialized = JSON.stringify(message);
  for (const socket of sockets.clients) {
    if (socket.readyState === 1 && socket.userId === Number(userId)) {
      try {
        socket.send(serialized);
      } catch {
        socket.terminate();
      }
    }
  }
}

// Telemetry is stored by the ingesters; they publish live events over MQTT for WebSocket push.
const liveEvents = createLiveEvents({ mqttUrl: process.env.MQTT_URL, broadcastToUser });
sockets.on("connection", (webSocket) => {
  liveEvents.addUser(webSocket.userId);
  webSocket.once("close", () => liveEvents.removeUser(webSocket.userId));
});

app.get("/api/system", requireAuth, (_req, res) => res.json(systemMonitor.snapshot()));
app.get("/api/system/retention", requireAuth, async (req, res) => {
  const { rows: [policy] } = await pool.query("SELECT hours FROM readings_retention WHERE singleton");
  res.json({ hours: policy?.hours ?? defaultRetentionHours, canUpdate: canUpdateRetention(req) });
});
app.put("/api/system/retention", requireAuth, async (req, res) => {
  if (!canUpdateRetention(req)) {
    return res.status(403).json({ error: "Only the retention administrator can update this setting" });
  }
  const { hours, previousHours } = req.body;
  if (!validRetentionHours(hours) || !validRetentionHours(previousHours)) {
    return res.status(400).json({ error: "Retention must be a whole number from 1 to 400 hours" });
  }
  const { rows: [policy] } = await pool.query(
    `INSERT INTO readings_retention (singleton, hours)
     SELECT true, $1
     WHERE $2 = COALESCE((SELECT hours FROM readings_retention WHERE singleton), $3)
     ON CONFLICT (singleton) DO UPDATE SET hours = EXCLUDED.hours
     WHERE readings_retention.hours = $2
     RETURNING hours`,
    [hours, previousHours, defaultRetentionHours]
  );
  if (!policy) return res.status(409).json({ error: "Retention changed. Reload the page before updating." });
  res.json(policy);
});
app.use("/api/auth", createAuthRouter({ pool, requireAuth }));
app.use("/api/sessions", createSessionsRouter({ pool, requireAuth }));
app.use("/api/devices", createDevicesRouter({ pool, requireAuth, broadcastToUser }));
app.use("/api", createInternalRouter({ pool, broadcastToUser }));
app.use("/api/simulations", createSimulationsRouter({ pool, requireAuth }));

// WebSocket authentication uses the same HTTP-only sid cookie as the REST API.
// Connections are associated with a user so events never cross user boundaries.
server.on("upgrade", async (request, socket, head) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  if (pathname !== "/ws") {
    socket.destroy();
    return;
  }

  const token = getCookie(request, AUTH_COOKIE);
  const origin = request.headers.origin;
  const forwardedProto = String(request.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const forwardedHost = String(request.headers["x-forwarded-host"] || request.headers.host || "").split(",")[0].trim();
  const requestOrigin = forwardedHost
    ? `${forwardedProto || (request.socket.encrypted ? "https" : "http")}://${forwardedHost}`
    : null;
  if (origin && !allowedOrigins.includes(origin) && origin !== requestOrigin) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  if (!token) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }

  try {
    const { rows: [session] } = await pool.query(
      `SELECT user_id
       FROM auth_sessions
       WHERE token_hash = $1 AND expires_at > NOW()`,
      [hashToken(token)]
    );

    if (!session) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    sockets.handleUpgrade(request, socket, head, (webSocket) => {
      webSocket.userId = Number(session.user_id);
      sockets.emit("connection", webSocket, request);
    });
  } catch (error) {
    console.error("WebSocket authentication failed:", error.message);
    socket.destroy();
  }
});

app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
app.use((error, _req, res, _next) => {
  console.error("Unhandled API error:", error.message);
  if (res.headersSent) return;
  res.status(500).json({ error: "Server error" });
});

await pool.query(`
  CREATE TABLE IF NOT EXISTS readings_retention (
    singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK (singleton),
    hours INTEGER NOT NULL CHECK (hours BETWEEN 1 AND 400)
  )
`);
server.listen(port, () => console.log(`Manager listening on port ${port}`));

async function shutdown(signal) {
  console.log(`${signal} received; shutting down manager`);
  for (const socket of sockets.clients) socket.close(1001, "Server shutting down");
  server.close(async () => {
    await liveEvents.close();
    await systemMonitor.close();
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
