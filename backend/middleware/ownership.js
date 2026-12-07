const pool = require("../db");
const log = require("../utils/logger");

// Authorization: a user may only act on accounts they own.
// Assumes the backend member creates: accounts(id INTEGER, user_id INTEGER)
// Use after requireAuth.
function requireAccountOwner(getAccountId = (req) => req.params.accountId) {
    return async (req, res, next) => {
        const accountId = Number(getAccountId(req));

        if (!Number.isInteger(accountId) || accountId < 1 || accountId > 2147483647) {
            return res.status(400).json({ error: "Invalid account id" });
        }

        const { rowCount } = await pool.query(
            "SELECT 1 FROM accounts WHERE id = $1 AND user_id = $2",
            [accountId, req.user.id]
        );

        if (rowCount === 0) {
            log("warn", "access_denied", { userId: req.user.id, accountId, ip: req.ip });
            // 404 so attackers cannot discover which account ids exist
            return res.status(404).json({ error: "Account not found" });
        }

        req.accountId = accountId;
        next();
    };
}

module.exports = { requireAccountOwner };
