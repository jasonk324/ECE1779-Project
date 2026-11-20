import express from "express";
import cors from "cors";
import http from "node:http";
import bcrypt from "bcryptjs";
import pg from "pg";
import { WebSocketServer } from "ws";
import { CLICK, registerHandler } from "../../../common/commmon.js";
import { managerMessages } from "../../../common/messages.js";
import { deviceIdPattern, initializeDevice } from "../MQTT/mqttmanager.js";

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
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin && !origins.includes(req.headers.origin))
        return res.status(403).json({ error: "Origin not allowed" });
    next();
});


function handle(_req, res) {
    res.json({ message: "Hello from the API" });
}
registerHandler("api", app, CLICK, handle);

const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on("error", (error) => console.error("PostgreSQL connection error:", error.message));
const sensorTypes = new Set(["na", "r", "2d", "i", "s", "b"]);

async function registerClient(req, res) {
    const { username, password, deviceid, devicename, updateintervalseconds, sensors } = req.body;
    if (typeof username !== "string" || !username || typeof password !== "string" || !password ||
        typeof deviceid !== "string" || !deviceIdPattern.test(deviceid) ||
        typeof devicename !== "string" || !devicename.trim() ||
        !Number.isFinite(updateintervalseconds) || updateintervalseconds <= 0 ||
        !Array.isArray(sensors) || !sensors.length ||
        sensors.some((sensor) => !sensor || typeof sensor.sensorname !== "string" ||
            !sensor.sensorname.trim() || !sensorTypes.has(sensor.unit) ||
            (sensor.unitname != null && typeof sensor.unitname !== "string")) ||
        new Set(sensors.map((sensor) => sensor.sensorname)).size !== sensors.length) {
        return res.status(400).json({ error: "Invalid device registration data" });
    }

    const { rows: [user] } = await pool.query(
        "SELECT id, password_hash FROM users WHERE username = $1", [username],
    );
    if (!user || !await bcrypt.compare(password, user.password_hash)) {
        return res.status(401).json({ error: "Invalid username or password" });
    }

    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        const { rows: [device] } = await db.query(
            `INSERT INTO devices (config_device_id, user_id, name, update_interval_seconds)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (config_device_id) DO UPDATE
                 SET name = EXCLUDED.name, update_interval_seconds = EXCLUDED.update_interval_seconds
                 WHERE devices.user_id = EXCLUDED.user_id
             RETURNING id`,
            [deviceid, user.id, devicename, updateintervalseconds],
        );
        if (!device) {
            await db.query("ROLLBACK");
            return res.status(409).json({ error: "Device ID belongs to another user" });
        }
        for (const sensor of sensors) {
            await db.query(
                `INSERT INTO sensor_info (device_id, name, data_type, unit_name) VALUES ($1, $2, $3, $4)
                 ON CONFLICT (device_id, name) DO NOTHING`,
                [device.id, sensor.sensorname, sensor.unit, sensor.unitname ?? null],
            );
        }
        await db.query("COMMIT");
    } catch (error) {
        await db.query("ROLLBACK");
        throw error;
    } finally {
        db.release();
    }

    try {
        const mqtt = await initializeDevice(deviceid);
        return res.json({ deviceid, mqtt });
    } catch (error) {
        console.error("MQTT initialization failed:", error.message);
        return res.status(503).json({ error: "Telemetry unavailable. Retry registration." });
    }
}

registerHandler("api", app, managerMessages.registerClient, async (req, res) => {
    try {
        await registerClient(req, res);
    } catch (error) {
        console.error("Device registration failed:", error.message);
        res.status(500).json({ error: "Device registration failed" });
    }
});

if (process.env.PGHOST) {
    await pool.query("SELECT 1");
}

server.listen(port, () => {
    console.log(`API listening on port ${port}`);
});
