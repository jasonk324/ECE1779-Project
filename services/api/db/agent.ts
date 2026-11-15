import pool from "./pool";
import type { AgentRow } from "../../../common/common";

export async function getAgentById(id: string): Promise<AgentRow | null> {
    const result = await pool.query<AgentRow>(
        "SELECT * FROM agents WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

export async function updateAgentPosition(id: string, x: number, y: number): Promise<AgentRow | null> {
    const result = await pool.query<AgentRow>(
        "UPDATE agents SET x = $1, y = $2 WHERE id = $3 RETURNING *",
        [x, y, id]
    );

    return result.rows[0] ?? null;
}

