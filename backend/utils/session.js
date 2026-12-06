const crypto = require("crypto");

const COOKIE = "session";

const cookieOptions = () => ({
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.COOKIE_SECURE !== "false",
    path: "/api"
});

// CSRF token is bound to one session token and cannot be forged without the secret
const csrfFor = (token) =>
    crypto.createHmac("sha256", process.env.JWT_SECRET).update("csrf:" + token).digest("hex");

function readToken(req) {
    const match = (req.headers.cookie || "").match(/(?:^|;\s*)session=([^;]+)/);
    return match ? match[1] : null;
}

function csrfValid(req, token) {
    const given = Buffer.from(String(req.headers["x-csrf-token"] || ""));
    const expected = Buffer.from(csrfFor(token));
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const publicUser = (row) => ({
    id: String(row.id),
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email
});

module.exports = { COOKIE, cookieOptions, csrfFor, readToken, csrfValid, publicUser };
