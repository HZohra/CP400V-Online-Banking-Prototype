const jwt = require("jsonwebtoken");
const pool = require("../db");
const log = require("../utils/logger");
const { readToken, csrfFor, csrfValid, publicUser } = require("../utils/session");

// Verifies the token, then checks it has not been revoked by logout
async function requireAuth(req, res, next) {
    const token = readToken(req);

    if (!token) {
        return res.status(401).json({ error: "Authentication required" });
    }

    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    } catch (error) {
        log("warn", "token_rejected", { reason: error.name, ip: req.ip });
        return res.status(401).json({ error: "Invalid or expired token" });
    }

    const { rows } = await pool.query(
        "SELECT id, email, first_name, last_name, token_version FROM users WHERE id = $1",
        [payload.sub]
    );

    if (!rows[0] || rows[0].token_version !== payload.ver) {
        log("warn", "token_revoked", { userId: Number(payload.sub), ip: req.ip });
        return res.status(401).json({ error: "Invalid or expired token" });
    }

    // Requests that change data must also send the CSRF token
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !csrfValid(req, token)) {
        log("warn", "csrf_rejected", { userId: rows[0].id, ip: req.ip });
        return res.status(403).json({ error: "Access denied" });
    }

    req.user = { ...publicUser(rows[0]), id: rows[0].id };
    req.csrfToken = csrfFor(token);
    next();
}

module.exports = { requireAuth };
