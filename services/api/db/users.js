const pool = require("./pool");

async function getUserById(id) {
    const result = await pool.query(
        "SELECT id, username, role FROM users WHERE id = $1",
        [id]
    );

    return result.rows[0] ?? null;
}

// Includes the password hash so the authentication layer can verify a login.
async function getUserByUsername(username) {
    const result = await pool.query(
        "SELECT * FROM users WHERE username = $1",
        [username]
    );

    return result.rows[0] ?? null;
}

// Hash the password before calling this function.
async function addNewUser(username, passwordHash, role = "agent") {
    const result = await pool.query(
        `INSERT INTO users (username, password_hash, role)
         VALUES ($1, $2, $3)
         RETURNING id, username, role`,
        [username, passwordHash, role]
    );

    return result.rows[0];
}

module.exports = { getUserById, getUserByUsername, addNewUser };
