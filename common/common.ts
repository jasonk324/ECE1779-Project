export interface AgentRow {
    id: string;
    user_id: string;
    x: number;
    y: number;
}

export type UserRole = "admin" | "agent";

export interface UserRow {
    id: string;
    username: string;
    role: UserRole;
}

export interface SessionRow {
    id: string;
    started_at: Date;
    ended_at: Date | null;
}

export interface AuthUserRow extends UserRow {
    password_hash: string;
}
