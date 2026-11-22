import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import {
  AUTH_COOKIE,
  clearAuthCookie,
  getCookie,
  hashToken,
  setAuthCookie,
} from "../middleware/auth.js";

export function createAuthRouter({ pool, requireAuth }) {
  const router = Router();

  router.post("/register", async (req, res) => {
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
        user: { id: user.id, username: user.username },
      });
    } catch (error) {
      await db.query("ROLLBACK");
      if (error.code === "23505") {
        return res.status(409).json({ error: "Username already exists" });
      }
      throw error;
    } finally {
      db.release();
    }
  });

  router.post("/login", async (req, res) => {
    const { username, password } = req.body;
    if (typeof username !== "string" || typeof password !== "string" ||
        !username.trim() || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }

    const { rows: [user] } = await pool.query(
      `SELECT id, username, password_hash
       FROM users WHERE username = $1`,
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
      user: { id: user.id, username: user.username },
    });
  });

  router.post("/logout", async (req, res) => {
    const token = getCookie(req, AUTH_COOKIE);
    if (token) {
      await pool.query("DELETE FROM auth_sessions WHERE token_hash = $1", [hashToken(token)]);
    }
    clearAuthCookie(res);
    res.json({ message: "Logout successful" });
  });

  router.get("/me", requireAuth, (req, res) => {
    res.json({ authenticated: true, user: req.user });
  });

  return router;
}
