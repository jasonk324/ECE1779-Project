import { createHash } from "node:crypto";

export const AUTH_COOKIE = "sid";
export const SIMULATOR_SERVICE_TOKEN =
  process.env.SIMULATOR_SERVICE_TOKEN || "local-simulator-service-token";

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function getCookie(req, name) {
  const cookies = req.headers.cookie?.split(";") || [];

  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator === -1) continue;

    const key = cookie.slice(0, separator).trim();
    const value = cookie.slice(separator + 1).trim();

    if (key === name) {
      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }

  return null;
}

export function setAuthCookie(res, token) {
  const maxAge = 7 * 24 * 60 * 60;
  const secure = process.env.COOKIE_SECURE === "true" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${AUTH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
  );
}

export function clearAuthCookie(res) {
  const secure = process.env.COOKIE_SECURE === "true" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${AUTH_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

// export function setAuthCookie(res, token) {
//   const maxAge = 7 * 24 * 60 * 60;
//   const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
//   res.setHeader(
//     "Set-Cookie",
//     `${AUTH_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
//   );
// }

// export function clearAuthCookie(res) {
//   const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
//   res.setHeader(
//     "Set-Cookie",
//     `${AUTH_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
//   );
// }

export function createRequireAuth(pool) {
  return async function requireAuth(req, res, next) {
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
      next(error);
    }
  };
}

export function requireSimulatorService(req, res, next) {
  if (req.get("x-simulator-token") !== SIMULATOR_SERVICE_TOKEN) {
    return res.status(401).json({ error: "Simulator service authentication required" });
  }
  next();
}
