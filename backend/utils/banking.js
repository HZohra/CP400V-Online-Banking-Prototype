const pool = require("../db");
const { withTransaction } = require("./transaction");

const COLUMNS = "id, type, amount, balance_after, related_account_id, description, created_at";

// All three functions take the amount as a validated decimal string (see parseAmount)

async function deposit({ accountId, amount, description }) {
    return withTransaction(async (client) => {
        const { rows } = await client.query(
            "UPDATE accounts SET balance = balance + $1 WHERE id = $2 RETURNING balance",
            [amount, accountId]
        );
        const result = await client.query(
            `INSERT INTO transactions (account_id, type, amount, balance_after, description)
             VALUES ($1, 'deposit', $2, $3, $4) RETURNING ${COLUMNS}`,
            [accountId, amount, rows[0].balance, description]
        );
        return result.rows[0];
    });
}

// Returns the new transaction, or null when the balance is too low
async function withdraw({ accountId, amount, description }) {
    return withTransaction(async (client) => {
        // The balance check and the subtraction are one statement, so two
        // simultaneous withdrawals can never overdraw the account
        const { rows } = await client.query(
            `UPDATE accounts SET balance = balance - $1
             WHERE id = $2 AND balance >= $1 RETURNING balance`,
            [amount, accountId]
        );
        if (rows.length === 0) return null;

        const result = await client.query(
            `INSERT INTO transactions (account_id, type, amount, balance_after, description)
             VALUES ($1, 'withdrawal', $2, $3, $4) RETURNING ${COLUMNS}`,
            [accountId, amount, rows[0].balance, description]
        );
        return result.rows[0];
    });
}

// Returns { transaction, transferId } or { error: "destination_not_found" | "insufficient_funds" }
async function transfer({ fromAccountId, toAccountId, amount, description }) {
    return withTransaction(async (client) => {
        // Lock both accounts in id order. Two opposite transfers (A to B and B to A)
        // then queue up instead of waiting on each other forever (deadlock).
        const locked = await client.query(
            "SELECT id, balance FROM accounts WHERE id IN ($1, $2) ORDER BY id FOR UPDATE",
            [fromAccountId, toAccountId]
        );
        if (locked.rows.length !== 2) return { error: "destination_not_found" };

        const source = locked.rows.find((row) => row.id === fromAccountId);
        const enough = await client.query("SELECT $1::numeric >= $2::numeric AS ok", [source.balance, amount]);
        if (!enough.rows[0].ok) return { error: "insufficient_funds" };

        const sourceUpdate = await client.query(
            "UPDATE accounts SET balance = balance - $1 WHERE id = $2 RETURNING balance",
            [amount, fromAccountId]
        );
        const destUpdate = await client.query(
            "UPDATE accounts SET balance = balance + $1 WHERE id = $2 RETURNING balance",
            [amount, toAccountId]
        );

        // One row per account, linked by a shared transfer id
        const transferId = (await client.query("SELECT gen_random_uuid() AS id")).rows[0].id;
        const out = await client.query(
            `INSERT INTO transactions
                 (account_id, type, amount, balance_after, related_account_id, transfer_id, description)
             VALUES ($1, 'transfer_out', $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
            [fromAccountId, amount, sourceUpdate.rows[0].balance, toAccountId, transferId, description]
        );
        await client.query(
            `INSERT INTO transactions
                 (account_id, type, amount, balance_after, related_account_id, transfer_id, description)
             VALUES ($1, 'transfer_in', $2, $3, $4, $5, $6)`,
            [toAccountId, amount, destUpdate.rows[0].balance, fromAccountId, transferId, description]
        );
        return { transaction: out.rows[0], transferId };
    });
}

// Finds the chequing account of the registered user with this email, or null
async function findChequingByEmail(email) {
    const { rows } = await pool.query(
        `SELECT a.id FROM accounts a JOIN users u ON u.id = a.user_id
         WHERE u.email = $1 AND a.account_type = 'chequing'`,
        [email]
    );
    return rows[0] ? rows[0].id : null;
}

module.exports = { deposit, withdraw, transfer, findChequingByEmail };
