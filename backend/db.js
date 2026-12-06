const { Pool } = require("pg");

// The backend connects as a limited role, not the PostgreSQL superuser
const pool = new Pool({
    host: process.env.DB_HOST || "database",
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.POSTGRES_DB,
    user: process.env.APP_DB_USER,
    password: process.env.APP_DB_PASSWORD,
    connectionTimeoutMillis: 5000
});

pool.on("error", (error) => console.error("Database pool error:", error.message));

module.exports = pool;
