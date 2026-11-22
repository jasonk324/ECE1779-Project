import pg from "pg";

const pool = new pg.Pool({
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: Number(process.env.PGPOOL_MAX || 10),
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

export default pool;
