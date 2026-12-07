const express = require("express");
const pool = require("../db");
const log = require("../utils/logger");
const { requireAuth } = require("../middleware/auth");
const { requireAccountOwner } = require("../middleware/ownership");
const { parseDescription } = require("../utils/transaction");
const banking = require("../utils/banking");

// Routes shaped for the web frontend (frontend/app/src/services/api.ts).
// Money here is whole cents (integer), account ids are strings, and a transfer
// names the recipient by email. They call the same banking code as /accounts/:id/*.
const router = express.Router();

router.use(requireAuth);

const MAX_CENTS = 999999999; // 9,999,999.99
const MAX_HISTORY_ROWS = 5000;

// 2550 -> "25.50", or null if not a whole number of cents in range
function centsToAmount(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_CENTS) return null;
    return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}

// Names the frontend uses for each stored transaction type
const FRONTEND_TYPE = {
    deposit: "deposit",
    withdrawal: "withdraw",
    transfer_in: "incoming",
    transfer_out: "transfer"
};

function readPayment(req, res) {
    const body = req.body || {};
    const amount = centsToAmount(body.amount);
    if (!amount) {
        res.status(400).json({ error: "amount must be a whole number of cents between 1 and 999999999" });
        return null;
    }
    const description = parseDescription(body.description);
    if (description === false) {
        res.status(400).json({ error: "description must be text of at most 255 characters" });
        return null;
    }
    return { amount, description };
}

// Everything the user has done, across all their accounts, newest first
router.get("/", async (req, res) => {
    const { rows } = await pool.query(
        `SELECT t.id, t.account_id, t.type, (t.amount * 100)::bigint AS cents, t.description, t.created_at
         FROM transactions t JOIN accounts a ON a.id = t.account_id
         WHERE a.user_id = $1
         ORDER BY t.created_at DESC, t.id DESC LIMIT $2`,
        [req.user.id, MAX_HISTORY_ROWS]
    );
    res.set("Cache-Control", "no-store");
    res.json(rows.map((row) => ({
        id: String(row.id),
        accountId: String(row.account_id),
        type: FRONTEND_TYPE[row.type],
        amount: Number(row.cents),
        date: row.created_at,
        description: row.description || "",
        status: "completed"
    })));
});

router.post("/deposit", requireAccountOwner((req) => (req.body || {}).accountId), async (req, res) => {
    const input = readPayment(req, res);
    if (!input) return;

    await banking.deposit({ accountId: req.accountId, ...input });
    log("info", "deposit", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.status(204).end();
});

router.post("/withdraw", requireAccountOwner((req) => (req.body || {}).accountId), async (req, res) => {
    const input = readPayment(req, res);
    if (!input) return;

    const transaction = await banking.withdraw({ accountId: req.accountId, ...input });
    if (!transaction) {
        log("warn", "withdraw_insufficient_funds", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
        return res.status(422).json({ error: "Insufficient funds" });
    }
    log("info", "withdrawal", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.status(204).end();
});

// Sends money from one of your accounts to the chequing account of a registered email
router.post("/transfer", requireAccountOwner((req) => (req.body || {}).accountId), async (req, res) => {
    const input = readPayment(req, res);
    if (!input) return;

    const { recipient } = req.body;
    if (typeof recipient !== "string" || recipient.length > 254 || !recipient.includes("@")) {
        return res.status(400).json({ error: "recipient must be a registered email address" });
    }

    const toAccountId = await banking.findChequingByEmail(recipient.trim().toLowerCase());
    if (!toAccountId) {
        // Same answer for "no such user" and "user has no chequing account"
        return res.status(404).json({ error: "Recipient or account unavailable" });
    }
    if (toAccountId === req.accountId) {
        return res.status(400).json({ error: "Cannot transfer to the same account" });
    }

    const result = await banking.transfer({
        fromAccountId: req.accountId, toAccountId, amount: input.amount, description: input.description
    });

    if (result.error === "destination_not_found") {
        return res.status(404).json({ error: "Recipient or account unavailable" });
    }
    if (result.error === "insufficient_funds") {
        log("warn", "transfer_insufficient_funds", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
        return res.status(422).json({ error: "Insufficient funds" });
    }

    log("info", "transfer", {
        userId: req.user.id, fromAccountId: req.accountId, toAccountId, transferId: result.transferId, ip: req.ip
    });
    res.status(204).end();
});

module.exports = router;
