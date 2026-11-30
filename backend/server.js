const express = require("express");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.BACKEND_PORT || 3000);

app.use(express.json());

// Database connection configuration
const pool = new Pool({
    host: process.env.DB_HOST || "database",
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.POSTGRES_DB,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    connectionTimeoutMillis: 5000
});

// API status
app.get("/", (req, res) => {
    res.json({
        message: "Online Banking Prototype API",
        status: "running"
    });
});

// Backend health check
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "healthy",
        service: "backend"
    });
});

// Database connection check
app.get("/health/database", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.status(200).json({
            status: "healthy",
            database: "connected"
        });
    } catch (error) {
        console.error("Database connection failed:", error.message);

        res.status(503).json({
            status: "unhealthy",
            database: "disconnected"
        });
    }
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Backend running on port ${PORT}`);
});