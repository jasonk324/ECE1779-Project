
import express from "express";
import cors from "cors";
import http from "node:http";
import bcrypt from "bcryptjs";
import pg from "pg";
import { randomBytes, createHash } from "node:crypto";
import { WebSocketServer } from "ws";
import { CLICK, registerHandler } from "../../common/commmon.js";
import { managerMessages } from "../../common/messages.js";
import { deviceIdPattern, initializeDevice } from "../helpers/mqttmanager.js";

const app = express();
const server = http.createServer(app);
const sockets = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
const port = Number(process.env.PORT || 3000);
const origins = (process.env.ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:3000").split(",");

app.disable("x-powered-by");
app.use(cors({ origin: (origin, done) => done(null, !origin || origins.includes(origin)), credentials: true }));
app.use(express.json({ limit: "16kb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  req.body ??= {};

  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (!req.body || typeof req.body !== "object" || Array.isArray(req.body)))
    return res.status(400).json({ error: "A JSON object body is required" });

  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin && !origins.includes(req.headers.origin))
    return res.status(403).json({ error: "Origin not allowed" });

  next();
});

function handle(_req, res) {
  res.json({ message: "Hello from the API" });
}

registerHandler("api", app, CLICK, handle);

const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on("error", (error) => console.error("PostgreSQL connection error:", error.message));

// Authentication session helpers.
const AUTH_COOKIE = "sid";
const AUTH_SESSION_DAYS = 7;
const SIMULATOR_SERVICE_TOKEN = process.env.SIMULATOR_SERVICE_TOKEN || "local-simulator-service-token";

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function setAuthCookie(res, token) {
  const maxAge = AUTH_SESSION_DAYS * 24 * 60 * 60;
  res.setHeader(
    "Set-Cookie",
    `${AUTH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
  );
}

function clearAuthCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${AUTH_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
  );
}

function getCookie(req, name) {
  const cookies = req.headers.cookie?.split(";") || [];

  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator === -1) continue;

    const key = cookie.slice(0, separator).trim();
    const value = cookie.slice(separator + 1).trim();

    if (key === name) return decodeURIComponent(value);
  }

  return null;
}

async function requireAuth(req, res, next) {
  try {
    const token = getCookie(req, AUTH_COOKIE);

    if (!token) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { rows: [session] } = await pool.query(
      `SELECT u.id, u.username
       FROM auth_sessions a
       JOIN users u ON u.id = a.user_id
       WHERE a.token_hash = $1
         AND a.expires_at > NOW()`,
      [hashToken(token)]
    );

    if (!session) {
      clearAuthCookie(res);
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    req.user = { id: session.id, username: session.username };
    next();
  } catch (error) {
    console.error("Authentication check failed:", error.message);
    res.status(500).json({ error: "Authentication check failed" });
  }
}

// Account registration creates a user and their initial simulation session.
app.post("/api/auth/register", async (req, res) => {
  const { username, password } = req.body;

  if (
    typeof username !== "string" ||
    !/^[a-zA-Z0-9_-]{3,32}$/.test(username.trim()) ||
    typeof password !== "string" ||
    password.length < 6 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({
      error: "Username must be 3-32 characters. Password must be 6-72 bytes."
    });
  }

  const db = await pool.connect();

  try {
    await db.query("BEGIN");

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows: [user] } = await db.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username`,
      [username.trim(), passwordHash]
    );

    await db.query(
      `INSERT INTO sessions (user_id, name)
       VALUES ($1, 'Default Session')`,
      [user.id]
    );

    await db.query("COMMIT");

    res.status(201).json({
      message: "Account created successfully",
      user: { id: user.id, username: user.username }
    });
  } catch (error) {
    await db.query("ROLLBACK");

    if (error.code === "23505") {
      return res.status(409).json({ error: "Username already exists" });
    }

    console.error("Registration failed:", error.message);
    res.status(500).json({ error: "Registration failed" });
  } finally {
    db.release();
  }
});

// Login verifies the password and creates an HTTP-only browser session.
app.post("/api/auth/login", async (req, res) => {
  const { username, password } = req.body;

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !username.trim() ||
    !password
  ) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  try {
    const { rows: [user] } = await pool.query(
      `SELECT id, username, password_hash
       FROM users
       WHERE username = $1`,
      [username.trim()]
    );

    if (!user || !await bcrypt.compare(password, user.password_hash)) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    const token = randomBytes(32).toString("hex");

    await pool.query(
      `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.id, hashToken(token)]
    );

    setAuthCookie(res, token);
    res.json({
      message: "Login successful",
      user: { id: user.id, username: user.username }
    });
  } catch (error) {
    console.error("Login failed:", error.message);
    res.status(500).json({ error: "Login failed" });
  }
});

// Logout revokes the current browser session.
app.post("/api/auth/logout", async (req, res) => {
  try {
    const token = getCookie(req, AUTH_COOKIE);

    if (token) {
      await pool.query(
        "DELETE FROM auth_sessions WHERE token_hash = $1",
        [hashToken(token)]
      );
    }

    clearAuthCookie(res);
    res.json({ message: "Logout successful" });
  } catch (error) {
    console.error("Logout failed:", error.message);
    res.status(500).json({ error: "Logout failed" });
  }
});

// Returns the identity associated with the current browser session.
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ authenticated: true, user: req.user });
});

// Returns only simulation sessions owned by the authenticated user.
app.get("/api/sessions", requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, status, created_at, start_time, end_time
       FROM sessions
       WHERE user_id = $1
       ORDER BY created_at, id`,
      [req.user.id]
    );

    res.json(rows);
  } catch (error) {
    console.error("Session listing failed:", error.message);
    res.status(500).json({ error: "Unable to retrieve sessions" });
  }
});


// Broadcast an event to all connected WebSocket clients.
function broadcastMessage(message) {
  const serialized = JSON.stringify(message);

  for (const socket of sockets.clients) {
    if (socket.readyState === 1) {
      socket.send(serialized);
    }
  }
}

// Dedicated PostgreSQL connection for receiving notifications.
const notificationClient = new pg.Client();

notificationClient.on("error", (error) => {
  console.error("PostgreSQL notification connection error:", error.message);
});

await notificationClient.connect();
await notificationClient.query("LISTEN sensor_reading");

notificationClient.on("notification", (notification) => {
  if (notification.channel !== "sensor_reading") return;

  try {
    const event = JSON.parse(notification.payload);

    if (event.type !== "sensor_reading") return;

    broadcastMessage(event);
  } catch (error) {
    console.error("Invalid PostgreSQL notification:", error.message);
  }
});

console.log("Manager listening for PostgreSQL sensor notifications");

const sensorTypes = new Set(["na", "r", "2d", "i", "s", "b"]);

// Changed to fit 6 databases instead of 4
// Retrieves a session belonging to a specified user.
async function resolveSession(userId, sessionId = null) {
  const query = sessionId
    ? "SELECT id FROM sessions WHERE id = $1 AND user_id = $2"
    : "SELECT id FROM sessions WHERE user_id = $1 AND name = 'Default Session' ORDER BY id LIMIT 1";

  const params = sessionId ? [sessionId, userId] : [userId];
  const { rows: [session] } = await pool.query(query, params);

  return session ?? null;
}

// Changed to fit 6 databases instead of 4
// Validates optional session IDs supplied through API query parameters.
function parseSessionId(value) {
  if (value === undefined) return null;

  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value))
    return NaN;

  const id = Number(value);
  return Number.isSafeInteger(id) ? id : NaN;
}

// Changed to fit 6 databases instead of 4
// Registers devices under sessions and stores their mobility and initial coordinates.
async function registerClient(req, res) {
  const {
    ownerid,
    sessionid,
    deviceid,
    devicename,
    updateintervalseconds,
    sensors,
    ismobile = false,
    positionx = 0,
    positiony = 0,
  } = req.body;

  if (!Number.isSafeInteger(ownerid) || ownerid <= 0 ||
      !Number.isSafeInteger(sessionid) || sessionid <= 0 ||
      typeof deviceid !== "string" || !deviceIdPattern.test(deviceid) ||
      typeof devicename !== "string" || !devicename.trim() ||
      !Number.isFinite(updateintervalseconds) || updateintervalseconds <= 0 ||
      typeof ismobile !== "boolean" ||
      !Number.isSafeInteger(positionx) || positionx < 0 ||
      !Number.isSafeInteger(positiony) || positiony < 0 ||
      !Array.isArray(sensors) || !sensors.length ||
      sensors.some((sensor) => !sensor || typeof sensor.sensorname !== "string" ||
        !sensor.sensorname.trim() || !sensorTypes.has(sensor.unit) ||
        (sensor.unitname != null && typeof sensor.unitname !== "string")) ||
      new Set(sensors.map((sensor) => sensor.sensorname)).size !== sensors.length) {
    return res.status(400).json({ error: "Invalid device registration data" });
  }

  // Only the trusted simulator service can call this endpoint.
  const session = await resolveSession(ownerid, sessionid);
  if (!session) return res.status(404).json({ error: "Session not found" });

  const db = await pool.connect();

  try {
    await db.query("BEGIN");

    // Changed to fit 6 databases instead of 4
    // Devices now belong to sessions and store mobility and coordinate information.
    // Device IDs are unique within a session rather than globally.
    const { rows: [device] } = await db.query(
      `INSERT INTO devices (
        session_id,
        config_device_id,
        name,
        update_interval_seconds,
        is_mobile,
        position_x,
        position_y
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (session_id, config_device_id) DO UPDATE
        SET name = EXCLUDED.name,
            update_interval_seconds = EXCLUDED.update_interval_seconds,
            is_mobile = EXCLUDED.is_mobile,
            position_x = EXCLUDED.position_x,
            position_y = EXCLUDED.position_y
      RETURNING id`,
      [
        session.id,
        deviceid,
        devicename,
        updateintervalseconds,
        ismobile,
        positionx,
        positiony,
      ],
    );

    // Existing sensor registration retained.
    for (const sensor of sensors) {
      await db.query(
        `INSERT INTO sensor_info (device_id, name, data_type, unit_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (device_id, name) DO NOTHING`,
        [device.id, sensor.sensorname, sensor.unit, sensor.unitname ?? null],
      );
    }

    await db.query("COMMIT");


    broadcastMessage({
      type: "device_registered",
      sessionid: session.id,
      device: {
        deviceid,
        devicename,
        sessionid: session.id,
        ismobile,
        positionx,
        positiony,
        updateintervalseconds,
        sensors: sensors.map((sensor) => ({
          sensorname: sensor.sensorname,
          unit: sensor.unit,
          unitname: sensor.unitname ?? null,
          value: null,
          recorded_at: null
        }))
      }
    });


  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }

  try {
    // Changed to fit 6 databases instead of 4
    // Passes the session ID to generate a session-specific MQTT telemetry topic.
    const mqtt = await initializeDevice(deviceid, session.id);
    return res.json({ deviceid, sessionid: session.id, mqtt });
  } catch (error) {
    console.error("MQTT initialization failed:", error.message);
    return res.status(503).json({ error: "Telemetry unavailable. Retry registration." });
  }
}

registerHandler("api", app, managerMessages.registerClient, async (req, res) => {
  try {
    if (req.get("x-simulator-token") !== SIMULATOR_SERVICE_TOKEN) {
      return res.status(401).json({ error: "Simulator service authentication required" });
    }
    await registerClient(req, res);
  } catch (error) {
    console.error("Device registration failed:", error.message);
    res.status(500).json({ error: "Device registration failed" });
  }
});

// Changed to fit 6 databases instead of 4
// Retrieves devices belonging to a particular session, including their sensors and latest readings.
async function listDevices(req, res) {
  const sessionId = parseSessionId(req.query.sessionid);

  if (Number.isNaN(sessionId))
    return res.status(400).json({ error: "Invalid session ID" });

  const session = await resolveSession(req.user.id, sessionId);

  if (!session)
    return res.status(404).json({ error: "Session not found" });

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
    [session.id],
  );

  res.json(rows);
}

// Changed to fit 6 databases instead of 4
// Retrieves readings for a device within the requested session.
async function deviceReadings(req, res) {
  const { deviceid } = req.params;

  if (!deviceIdPattern.test(deviceid))
    return res.status(400).json({ error: "Invalid device ID" });

  const sessionId = parseSessionId(req.query.sessionid);

  if (Number.isNaN(sessionId))
    return res.status(400).json({ error: "Invalid session ID" });

  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 1000);
  const sensor = typeof req.query.sensor === "string" ? req.query.sensor : null;

  const session = await resolveSession(req.user.id, sessionId);

  if (!session)
    return res.status(404).json({ error: "Session not found" });

  const { rows: [device] } = await pool.query(
    `SELECT id
     FROM devices
     WHERE config_device_id = $1 AND session_id = $2`,
    [deviceid, session.id],
  );

  if (!device)
    return res.status(404).json({ error: "Device not found" });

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
    [device.id, sensor, limit],
  );

  res.json(rows);
}

// Changed to fit 6 databases instead of 4
// Moves a mobile device and records the movement in the same transaction.
async function moveDevice(req, res) {
  const { deviceid } = req.params;
  const { positionx, positiony } = req.body;
  const sessionId = parseSessionId(req.query.sessionid);

  if (!deviceIdPattern.test(deviceid))
    return res.status(400).json({ error: "Invalid device ID" });

  if (Number.isNaN(sessionId))
    return res.status(400).json({ error: "Invalid session ID" });

  if (!Number.isSafeInteger(positionx) || positionx < 0 ||
      !Number.isSafeInteger(positiony) || positiony < 0)
    return res.status(400).json({ error: "Invalid device coordinates" });

  const session = await resolveSession(req.user.id, sessionId);

  if (!session)
    return res.status(404).json({ error: "Session not found" });

  const db = await pool.connect();

  let movement;

  try {
    await db.query("BEGIN");

    // Changed to fit 6 databases instead of 4
    // Locks the device row while checking and updating its position.
    const { rows: [device] } = await db.query(
      `SELECT id, is_mobile, position_x, position_y
       FROM devices
       WHERE config_device_id = $1 AND session_id = $2
       FOR UPDATE`,
      [deviceid, session.id],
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
        deviceid,
        sessionid: session.id,
        positionx,
        positiony,
        moved: false,
      });
    }

    // Changed to fit 6 databases instead of 4
    // Updates the current coordinates in the devices table.
    await db.query(
      `UPDATE devices
       SET position_x = $1, position_y = $2
       WHERE id = $3`,
      [positionx, positiony, device.id],
    );

    // Changed to fit 6 databases instead of 4
    // Records the previous and new coordinates in movement_history.
    const { rows: [history] } = await db.query(
      `INSERT INTO movement_history (
        device_id,
        previous_x,
        previous_y,
        new_x,
        new_y
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, moved_at`,
      [device.id, device.position_x, device.position_y, positionx, positiony],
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

  // Changed to fit 6 databases instead of 4
  // Broadcasts the confirmed position to connected WebSocket clients.
  broadcastMessage(movement);

  res.json(movement);
}

// Changed to fit 6 databases instead of 4
// Retrieves movement history for a device within a particular session.
async function deviceMovementHistory(req, res) {
  const { deviceid } = req.params;
  const sessionId = parseSessionId(req.query.sessionid);

  if (!deviceIdPattern.test(deviceid))
    return res.status(400).json({ error: "Invalid device ID" });

  if (Number.isNaN(sessionId))
    return res.status(400).json({ error: "Invalid session ID" });

  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 1000);

  const session = await resolveSession(req.user.id, sessionId);

  if (!session)
    return res.status(404).json({ error: "Session not found" });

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
    [deviceid, session.id, limit],
  );

  res.json(rows);
}

app.get("/api/devices", requireAuth, async (req, res) => {
  try {
    await listDevices(req, res);
  } catch (error) {
    console.error("GET /api/devices failed:", error.message);
    res.status(500).json({ error: "Request failed" });
  }
});

app.get("/api/devices/:deviceid/readings", requireAuth, async (req, res) => {
  try {
    await deviceReadings(req, res);
  } catch (error) {
    console.error("GET device readings failed:", error.message);
    res.status(500).json({ error: "Request failed" });
  }
});

// Changed to fit 6 databases instead of 4
// Registers the device movement and movement-history endpoints.
app.patch("/api/devices/:deviceid/position", requireAuth, async (req, res) => {
  try {
    await moveDevice(req, res);
  } catch (error) {
    console.error("Device movement failed:", error.message);
    res.status(500).json({ error: "Device movement failed" });
  }
});

app.get("/api/devices/:deviceid/movements", requireAuth, async (req, res) => {
  try {
    await deviceMovementHistory(req, res);
  } catch (error) {
    console.error("Movement history retrieval failed:", error.message);
    res.status(500).json({ error: "Movement history retrieval failed" });
  }
});

// Simulated devices live in the simulator service; the API forwards these requests to it.
const simulatorUrl = process.env.SIMULATOR_URL || "http://simulator:4000";

async function proxyToSimulator(req, res) {
  const rawSessionId = req.method === "POST" ? req.body.sessionid : req.query.sessionid;
  const sessionId = parseSessionId(String(rawSessionId ?? ""));
  if (!sessionId || Number.isNaN(sessionId)) {
    return res.status(400).json({ error: "A valid session ID is required" });
  }

  const session = await resolveSession(req.user.id, sessionId);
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
      "x-simulator-token": SIMULATOR_SERVICE_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });

  if (response.status === 204) return res.status(204).end();
  res.status(response.status).json(await response.json());
}

for (const message of [
  managerMessages.listSimulations,
  managerMessages.startSimulation,
  managerMessages.stopSimulation,
]) {
  registerHandler("api", app, message, (req, res) => {
    requireAuth(req, res, async () => {
      try {
        await proxyToSimulator(req, res);
      } catch (error) {
        console.error("Simulator request failed:", error.message);
        res.status(502).json({ error: "Simulator unavailable" });
      }
    });
  });
}

if (process.env.PGHOST) {
  await pool.query("SELECT 1");
}

server.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
