import pool from "./pool";
import type { AuthUserRow, UserRole, UserRow } from "../../../common/common";

export async function getUserById(id: string): Promise<UserRow | null> {
    const result = await pool.query<UserRow>(
        "SELECT id, username, role FROM users WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

// Includes the password hash so the authentication layer can verify a login.
export async function getUserByUsername(username: string): Promise<AuthUserRow | null> {
    const result = await pool.query<AuthUserRow>(
        "SELECT * FROM users WHERE username = $1",
        [username]
    );

    return result.rows[0] ?? null;
}

// Hash the password before calling this function.
export async function addNewUser(username: string, passwordHash: string, role: UserRole = "agent"): Promise<UserRow> {
    const result = await pool.query<UserRow>(
        `INSERT INTO users (username, password_hash, role)
         VALUES ($1, $2, $3)
         RETURNING id, username, role`,
        [username, passwordHash, role]
    );

    return result.rows[0];
}

