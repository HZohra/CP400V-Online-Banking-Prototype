const express = require("express");
const pool = require("../db");
const log = require("../utils/logger");
const { requireAuth } = require("../middleware/auth");
const { requireAccountOwner } = require("../middleware/ownership");

const router = express.Router();
const ACCOUNT_TYPES = ["chequing", "savings"];

// NUMERIC columns are returned as strings so money never becomes a float
const publicAccount = (row) => ({
    id: row.id,
    accountType: row.account_type,
    balance: row.balance,
    currency: row.currency,
    createdAt: row.created_at
});

router.use(requireAuth);

// List the logged-in user's accounts (dashboard).
// Shaped for the frontend: a plain array, string ids, balance in whole cents.
router.get("/", async (req, res) => {
    const { rows } = await pool.query(
        `SELECT id, account_type, (balance * 100)::bigint AS cents, currency
         FROM accounts WHERE user_id = $1 ORDER BY id`,
        [req.user.id]
    );
    res.set("Cache-Control", "no-store");
    res.json(rows.map((row) => ({
        id: String(row.id),
        name: row.account_type === "chequing" ? "Chequing" : "Savings",
        balance: Number(row.cents),
        accountType: row.account_type,
        currency: row.currency
    })));
});

// Open a new account
router.post("/", async (req, res) => {
    const { accountType } = req.body || {};

    if (!ACCOUNT_TYPES.includes(accountType)) {
        return res.status(400).json({ error: "accountType must be 'chequing' or 'savings'" });
    }

    try {
        const { rows } = await pool.query(
            `INSERT INTO accounts (user_id, account_type) VALUES ($1, $2)
             RETURNING id, account_type, balance, currency, created_at`,
            [req.user.id, accountType]
        );
        log("info", "account_opened", { userId: req.user.id, accountId: rows[0].id, ip: req.ip });
        res.status(201).json({ account: publicAccount(rows[0]) });
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({ error: "You already have this type of account" });
        }
        throw error;
    }
});

// View one account and its balance (owner only)
router.get("/:accountId", requireAccountOwner(), async (req, res) => {
    const { rows } = await pool.query(
        "SELECT id, account_type, balance, currency, created_at FROM accounts WHERE id = $1",
        [req.accountId]
    );
    res.set("Cache-Control", "no-store");
    res.json({ account: publicAccount(rows[0]) });
});

// Deposit, withdraw and history for one account
router.use("/:accountId", require("./transactions"));

module.exports = router;
