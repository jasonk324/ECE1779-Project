import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";
import mqtt from "mqtt";

const manager = new URL(process.env.MANAGER_URL || "http://api:3000");
const telemetryTopic = /^devices\/[1-9]\d*\/[a-zA-Z0-9_-]{1,100}\/telemetry$/;
const grantLifetimeMs = 60 * 60 * 1000;
const maxPayload = 256 * 1024;
const signingKey = Buffer.from(process.env.GATEWAY_SIGNING_KEY || "", "base64");

if (!process.env.MQTT_URL) {
  throw new Error("MQTT_URL is required");
}
if (signingKey.length !== 32) {
  throw new Error("GATEWAY_SIGNING_KEY must contain 32 base64-encoded bytes");
}

const upstream = mqtt.connect(process.env.MQTT_URL, {
  protocolVersion: 5,
  queueQoSZero: false,
});
upstream.on("error", (error) => console.error("Upstream MQTT:", error.message));

function signGrant(payload) {
  return createHmac("sha256", signingKey).update(payload).digest();
}

function issueGrant(topic) {
  const expires = Date.now() + grantLifetimeMs;
  const payload = Buffer.from(JSON.stringify({ topic, expires })).toString("base64url");
  return { token: `${payload}.${signGrant(payload).toString("base64url")}`, expires };
}

function verifyGrant(token) {
  if (!/^[A-Za-z0-9_-]{1,512}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [payload, encodedSignature] = token.split(".");
  const signature = Buffer.from(encodedSignature, "base64url");
  if (!timingSafeEqual(signature, signGrant(payload))) return null;

  const grant = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  return grant.expires > Date.now() ? grant : null;
}

function managerRequest(path, body, cookie) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  return fetch(new URL(path, manager), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: maxPayload }));
app.get("/healthz", (_req, res) => res.sendStatus(upstream.connected ? 200 : 503));
app.post("/device-gateway/register", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { username, password, device } = req.body ?? {};
  if (typeof username !== "string" || typeof password !== "string" ||
      !device || typeof device !== "object" || Array.isArray(device)) {
    return res.status(400).json({ error: "Username, password, and device are required" });
  }

  let cookie;
  try {
    const login = await managerRequest("/api/auth/login", { username, password });
    if (login.status === 401) return res.status(401).json({ error: "Invalid username or password" });
    if (!login.ok) return res.status(502).json({ error: "Manager login failed" });
    cookie = login.headers.getSetCookie().find((value) => value.startsWith("sid="))?.split(";")[0];
    if (!cookie) return res.status(502).json({ error: "Manager did not return a session" });

    const registration = await managerRequest("/api/devices/register", device, cookie);
    const details = await registration.json();
    if (!registration.ok) {
      return res.status(registration.status).json({ error: details.error || "Device registration failed" });
    }
    const topic = details.mqtt?.topic;
    if (typeof topic !== "string" || !telemetryTopic.test(topic)) {
      return res.status(502).json({ error: "Manager did not return a telemetry topic" });
    }
    const grant = issueGrant(topic);
    return res.status(201).json({
      deviceid: details.deviceid,
      sessionid: details.sessionid,
      token: grant.token,
      expires: grant.expires,
    });
  } catch (error) {
    console.error("Gateway registration:", error.message);
    return res.status(502).json({ error: "Manager unavailable" });
  } finally {
    if (cookie) {
      try {
        const logout = await managerRequest("/api/auth/logout", {}, cookie);
        if (!logout.ok) console.error("Gateway manager logout failed:", logout.status);
      } catch (error) {
        console.error("Gateway manager logout:", error.message);
      }
    }
  }
});

app.post("/device-gateway/readings", async (req, res) => {
  const authorization = req.get("Authorization") || "";
  const grant = authorization.startsWith("Bearer ") ? verifyGrant(authorization.slice(7)) : null;
  if (!grant) return res.status(401).json({ error: "Device session is invalid or expired" });

  const { readings } = req.body ?? {};
  if (!Array.isArray(readings) || !readings.length) {
    return res.status(400).json({ error: "A readings array is required" });
  }
  if (!upstream.connected) return res.status(503).json({ error: "Telemetry broker unavailable" });
  try {
    await upstream.publishAsync(grant.topic, JSON.stringify({ readings }), { qos: 1 });
    return res.status(202).json({ accepted: true });
  } catch (error) {
    console.error("Gateway telemetry:", error.message);
    return res.status(503).json({ error: "Telemetry broker unavailable" });
  }
});

app.listen(Number(process.env.GATEWAY_PORT || 8080));
