const { Pool } = require("pg");

const pool = new Pool({
    host: process.env.PGHOST || "postgres",
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || "robot_user",
    password: process.env.PGPASSWORD || "robot_password",
    database: process.env.PGDATABASE || "robot_simulation"
});

module.exports = pool;
