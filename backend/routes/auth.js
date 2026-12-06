const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");
const pool = require("../db");
const log = require("../utils/logger");
const { requireAuth } = require("../middleware/auth");
const { COOKIE, cookieOptions, csrfFor, publicUser } = require("../utils/session");

const router = express.Router();
const SALT_ROUNDS = 12;
// Compared against when the email is unknown, so response time does not reveal it
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again later." }
});

function readCredentials(body) {
    const { email, password } = body || {};
    if (typeof email !== "string" || typeof password !== "string") return null;
    return { email: email.trim().toLowerCase(), password };
}

// Sets the session cookie and returns { user, csrfToken }
function startSession(res, row, status) {
    const token = jwt.sign({ ver: row.token_version }, process.env.JWT_SECRET, {
        algorithm: "HS256",
        subject: String(row.id),
        expiresIn: "15m"
    });
    res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: 15 * 60 * 1000 });
    res.set("Cache-Control", "no-store");
    res.status(status).json({ user: publicUser(row), csrfToken: csrfFor(token) });
}

const readName = (value) =>
    typeof value === "string" && value.trim().length > 0 && value.trim().length <= 100 ? value.trim() : null;

router.post("/register", limiter, async (req, res) => {
    const input = readCredentials(req.body);

    if (!input || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
        return res.status(400).json({ error: "A valid email and password are required" });
    }

    // bcrypt only uses the first 72 bytes of a password
    if (input.password.length < 12 || Buffer.byteLength(input.password) > 72) {
        return res.status(400).json({ error: "Password must be at least 12 characters and at most 72 bytes" });
    }

    const firstName = readName(req.body.firstName);
    const lastName = readName(req.body.lastName);

    if (!firstName || !lastName) {
        return res.status(400).json({ error: "First and last name are required" });
    }

    const hash = await bcrypt.hash(input.password, SALT_ROUNDS);

    try {
        const { rows } = await pool.query(
            `INSERT INTO users (first_name, last_name, email, password_hash)
             VALUES ($1, $2, $3, $4) RETURNING id, first_name, last_name, email, token_version`,
            [firstName, lastName, input.email, hash]
        );
        log("info", "user_registered", { userId: rows[0].id, ip: req.ip });
        startSession(res, rows[0], 201);
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({ error: "Registration could not be completed" });
        }
        throw error;
    }
});

router.post("/login", limiter, async (req, res) => {
    const input = readCredentials(req.body);

    if (!input) {
        return res.status(400).json({ error: "Email and password are required" });
    }

    const { rows } = await pool.query(
        "SELECT id, email, first_name, last_name, password_hash, token_version FROM users WHERE email = $1",
        [input.email]
    );
    const user = rows[0];
    const matches = await bcrypt.compare(input.password, user ? user.password_hash : DUMMY_HASH);

    if (!user || !matches) {
        log("warn", "login_failed", { ip: req.ip });
        return res.status(401).json({ error: "Invalid email or password" });
    }

    log("info", "login_succeeded", { userId: user.id, ip: req.ip });
    startSession(res, user, 200);
});

router.get("/me", requireAuth, (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ user: { ...req.user, id: String(req.user.id) }, csrfToken: req.csrfToken });
});

// Revokes every token previously issued to this user
router.post("/logout", requireAuth, async (req, res) => {
    await pool.query("UPDATE users SET token_version = token_version + 1 WHERE id = $1", [req.user.id]);
    log("info", "logout", { userId: req.user.id, ip: req.ip });
    res.clearCookie(COOKIE, cookieOptions());
    res.status(204).end();
});

module.exports = router;
