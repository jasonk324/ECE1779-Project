export async function resolveSession(pool, userId, sessionId = null) {
  const query = sessionId
    ? `SELECT id FROM sessions WHERE id = $1 AND user_id = $2`
    : `SELECT id FROM sessions
       WHERE user_id = $1 AND name = 'Default Session'
       ORDER BY id LIMIT 1`;

  const params = sessionId ? [sessionId, userId] : [userId];
  const { rows: [session] } = await pool.query(query, params);
  return session ?? null;
}
