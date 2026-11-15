import pool from "./pool";
import type { SessionRow } from "../../../common/common";

export async function getSessionById(id: string): Promise<SessionRow | null> {
    const result = await pool.query<SessionRow>(
        "SELECT * FROM sessions WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

export async function addNewSession(): Promise<SessionRow> {
    const result = await pool.query<SessionRow>(
        "INSERT INTO sessions DEFAULT VALUES RETURNING *"
    );

    return result.rows[0];
}

