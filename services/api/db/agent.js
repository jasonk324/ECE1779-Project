const pool = require("./pool");

async function getAgentById(id) {
    const result = await pool.query(
        "SELECT * FROM agents WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

async function updateAgentPosition(id, x, y) {
    const result = await pool.query(
        "UPDATE agents SET x = $1, y = $2 WHERE id = $3 RETURNING *",
        [x, y, id]
    );

    return result.rows[0] ?? null;
}

module.exports = { getAgentById, updateAgentPosition };
