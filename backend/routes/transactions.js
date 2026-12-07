const express = require("express");
const pool = require("../db");
const log = require("../utils/logger");
const { requireAccountOwner } = require("../middleware/ownership");
const { withTransaction, parseAmount, parseDescription } = require("../utils/transaction");

// Mounted at /accounts/:accountId. The parent router already runs requireAuth.
const router = express.Router({ mergeParams: true });

router.use(requireAccountOwner());

const publicTransaction = (row) => ({
    id: row.id,
    type: row.type,
    amount: row.amount,
    balanceAfter: row.balance_after,
    relatedAccountId: row.related_account_id,
    description: row.description,
    createdAt: row.created_at
});

function readMoneyRequest(req, res) {
    const amount = parseAmount(req.body && req.body.amount);
    if (!amount) {
        res.status(400).json({ error: "amount must be a positive number with at most 2 decimals (max 9999999.99)" });
        return null;
    }
    const description = parseDescription(req.body.description);
    if (description === false) {
        res.status(400).json({ error: "description must be text of at most 255 characters" });
        return null;
    }
    return { amount, description };
}

router.post("/deposit", async (req, res) => {
    const input = readMoneyRequest(req, res);
    if (!input) return;

    const transaction = await withTransaction(async (client) => {
        const { rows } = await client.query(
            "UPDATE accounts SET balance = balance + $1 WHERE id = $2 RETURNING balance",
            [input.amount, req.accountId]
        );
        const result = await client.query(
            `INSERT INTO transactions (account_id, type, amount, balance_after, description)
             VALUES ($1, 'deposit', $2, $3, $4)
             RETURNING id, type, amount, balance_after, related_account_id, description, created_at`,
            [req.accountId, input.amount, rows[0].balance, input.description]
        );
        return result.rows[0];
    });

    log("info", "deposit", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.set("Cache-Control", "no-store");
    res.status(201).json({ transaction: publicTransaction(transaction) });
});

router.post("/withdraw", async (req, res) => {
    const input = readMoneyRequest(req, res);
    if (!input) return;

    const transaction = await withTransaction(async (client) => {
        // The balance check and the subtraction are one statement, so two
        // simultaneous withdrawals can never overdraw the account
        const { rows } = await client.query(
            `UPDATE accounts SET balance = balance - $1
             WHERE id = $2 AND balance >= $1 RETURNING balance`,
            [input.amount, req.accountId]
        );
        if (rows.length === 0) return null;

        const result = await client.query(
            `INSERT INTO transactions (account_id, type, amount, balance_after, description)
             VALUES ($1, 'withdrawal', $2, $3, $4)
             RETURNING id, type, amount, balance_after, related_account_id, description, created_at`,
            [req.accountId, input.amount, rows[0].balance, input.description]
        );
        return result.rows[0];
    });

    if (!transaction) {
        log("warn", "withdraw_insufficient_funds", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
        return res.status(422).json({ error: "Insufficient funds" });
    }

    log("info", "withdrawal", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.set("Cache-Control", "no-store");
    res.status(201).json({ transaction: publicTransaction(transaction) });
});

// Transaction history, newest first. ?limit=1..100 (default 50) and ?offset=0.. for paging
router.get("/transactions", async (req, res) => {
    const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);

    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0) {
        return res.status(400).json({ error: "limit must be 1-100 and offset 0 or more" });
    }

    const { rows } = await pool.query(
        `SELECT id, type, amount, balance_after, related_account_id, description, created_at
         FROM transactions WHERE account_id = $1
         ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
        [req.accountId, limit, offset]
    );
    res.set("Cache-Control", "no-store");
    res.json({ transactions: rows.map(publicTransaction), limit, offset });
});

module.exports = router;
