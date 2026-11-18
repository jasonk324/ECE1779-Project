import express from "express";
import cors from "cors";
import http from "node:http";
import pg from "pg";
import { WebSocketServer } from "ws";
import { CLICK, registerHandler } from "../../../common/commmon.js";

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

if (process.env.PGHOST) {
    const client = new pg.Client({ connectionTimeoutMillis: 5000 });
    await client.connect();
    try {
        await client.query("SELECT 1");
    } finally {
        await client.end();
    }
}

server.listen(port, () => {
    console.log(`API listening on port ${port}`);
});
