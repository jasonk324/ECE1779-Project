
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = 3000;

app.use(express.json());
app.use(cors());

// Connect to PostgreSQL
const pool = new Pool({
    host: "postgres",
    port: 5432,
    user: "robot_user",
    password: "robot_password",
    database: "robot_simulation"
});

// GET /
// Basic API welcome message
app.get("/", (req, res) => {
    
    res.status(200).json({message: "Cloud Robot Simulation API"});
});

// GET /robots
// Retrieve all registered robots from PostgreSQL
app.get("/robots", async (req, res) => {
    try {

        const result = await pool.query("SELECT * FROM robots ORDER BY id");
        res.status(200).json(result.rows);

    } catch (error) {

        console.error("Database error:", error);
        res.status(500).json({ error: "Unable to retrieve robots" });
    }
});

// GET /robots/:id
// Retrieve an individual robot from PostgreSQL
app.get("/robots/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(404).json({ error: "Robot not found" });
        }

        const result = await pool.query("SELECT * FROM robots WHERE id = $1", [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({error: "Robot not found"});
        }

        res.status(200).json(result.rows[0]);

    } catch (error) {

        console.error("Database error:", error);
        res.status(500).json({ error: "Unable to retrieve robot" });
    }
});

// GET /simulation
// Retrieve general simulation information
app.get("/simulation", async (req, res) => {
    try {
        const result = await pool.query("SELECT COUNT(*) FROM robots");

        res.status(200).json({
            simulation_id: "SIM-001",
            status: "running",
            environment: "local",
            robot_count: Number(result.rows[0].count),
            simulation_time: 125.4
        });

    } catch (error) {
        console.error("Database error:", error);
        res.status(500).json({ error: "Unable to retrieve simulation information" });
    }
});

// POST /robots
// Register a new robot in PostgreSQL
app.post("/robots", async (req, res) => {
    try {
        const { name, type } = req.body;

        if (!name) {
            return res.status(400).json({error: "Robot name is required"});
        }

        const result = await pool.query(
            `INSERT INTO robots (name, status, type)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [name, "idle", type || "mobile_robot"]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        
        console.error("Database error:", error);
        res.status(500).json({ error: "Unable to register robot" });
    }
});

// GET /telemetry
// Retrieve robot telemetry from the Python simulation worker
app.get("/telemetry", async (req, res) => {
    try {

        const response = await fetch("http://simulation-worker:8001/telemetry");
        const telemetry = await response.json();
        res.status(200).json(telemetry);

    } catch (error) {

        console.error("Simulation worker error:", error);
        res.status(500).json({error: "Unable to retrieve simulation telemetry"});
    }
});

// Create the database table and insert initial robots if empty
async function startServer() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS robots (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                status VARCHAR(50) NOT NULL,
                type VARCHAR(100) NOT NULL
            )
        `);

        const result = await pool.query(
            "SELECT COUNT(*) FROM robots"
        );

        // Insert the initial robots only if the table is empty
        if (Number(result.rows[0].count) === 0) {
            await pool.query(`
                INSERT INTO robots (name, status, type)
                VALUES
                    ('Robot-001', 'running', 'mobile_robot'),
                    ('Robot-002', 'idle', 'mobile_robot')
            `);
        }

        app.listen(port, "0.0.0.0", () => {
            console.log(`API running on http://localhost:${port}`);
        });

    } catch (error) {
        console.error("Unable to start API:", error);
        process.exit(1);
    }
}

startServer();
