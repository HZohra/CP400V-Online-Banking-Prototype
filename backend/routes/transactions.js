const express = require("express");
const pool = require("../db");
const log = require("../utils/logger");
const { requireAccountOwner } = require("../middleware/ownership");
const { parseAmount, parseDescription } = require("../utils/transaction");
const banking = require("../utils/banking");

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

    const transaction = await banking.deposit({ accountId: req.accountId, ...input });

    log("info", "deposit", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.set("Cache-Control", "no-store");
    res.status(201).json({ transaction: publicTransaction(transaction) });
});

router.post("/withdraw", async (req, res) => {
    const input = readMoneyRequest(req, res);
    if (!input) return;

    const transaction = await banking.withdraw({ accountId: req.accountId, ...input });

    if (!transaction) {
        log("warn", "withdraw_insufficient_funds", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
        return res.status(422).json({ error: "Insufficient funds" });
    }

    log("info", "withdrawal", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
    res.set("Cache-Control", "no-store");
    res.status(201).json({ transaction: publicTransaction(transaction) });
});

// Transfer from this account to any other existing account
router.post("/transfer", async (req, res) => {
    const input = readMoneyRequest(req, res);
    if (!input) return;

    const toAccountId = Number(req.body.toAccountId);
    if (!Number.isInteger(toAccountId) || toAccountId < 1 || toAccountId > 2147483647) {
        return res.status(400).json({ error: "toAccountId must be a valid account id" });
    }
    if (toAccountId === req.accountId) {
        return res.status(400).json({ error: "Cannot transfer to the same account" });
    }

    const result = await banking.transfer({
        fromAccountId: req.accountId, toAccountId, amount: input.amount, description: input.description
    });

    if (result.error === "destination_not_found") {
        return res.status(404).json({ error: "Destination account not found" });
    }
    if (result.error === "insufficient_funds") {
        log("warn", "transfer_insufficient_funds", { userId: req.user.id, accountId: req.accountId, ip: req.ip });
        return res.status(422).json({ error: "Insufficient funds" });
    }

    log("info", "transfer", {
        userId: req.user.id, fromAccountId: req.accountId, toAccountId, transferId: result.transferId, ip: req.ip
    });
    res.set("Cache-Control", "no-store");
    res.status(201).json({ transferId: result.transferId, transaction: publicTransaction(result.transaction) });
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
