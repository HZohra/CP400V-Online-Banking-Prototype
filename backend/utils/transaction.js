const pool = require("../db");

// Runs fn(client) inside one database transaction: all changes commit together or not at all
async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

// Money amounts: positive, at most 2 decimals, at most 9,999,999.99. Kept as a string, never a float.
function parseAmount(value) {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const text = String(value).trim();
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
    return Number(text) > 0 ? text : null;
}

function parseDescription(value) {
    if (value === undefined || value === null || value === "") return null;
    return typeof value === "string" && value.length <= 255 ? value : false;
}

module.exports = { withTransaction, parseAmount, parseDescription };
