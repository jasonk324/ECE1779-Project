import { Router } from "express";

export function createSessionsRouter({ pool, requireAuth }) {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, name, status, created_at, start_time, end_time
       FROM sessions
       WHERE user_id = $1
       ORDER BY created_at, id`,
      [req.user.id]
    );
    res.json(rows);
  });

  return router;
}
