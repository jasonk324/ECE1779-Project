const pool = require("./pool");

async function getSessionById(id) {
    const result = await pool.query(
        "SELECT * FROM sessions WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

async function addNewSession() {
    const result = await pool.query(
        "INSERT INTO sessions DEFAULT VALUES RETURNING *"
    );

    return result.rows[0];
}

module.exports = { getSessionById, addNewSession };
