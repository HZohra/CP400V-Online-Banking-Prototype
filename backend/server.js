const express = require("express");
const pool = require("./db");
const log = require("./utils/logger");
const requestLogger = require("./middleware/requestLogger");
const authRoutes = require("./routes/auth");
const accountRoutes = require("./routes/accounts");

// Refuse to start with missing or weak secrets
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error("JWT_SECRET must be set and at least 32 characters long");
    process.exit(1);
}

const app = express();
const PORT = Number(process.env.BACKEND_PORT || 3000);

app.disable("x-powered-by");
// Exactly one proxy (Nginx) sits in front of the backend
app.set("trust proxy", 1);
app.use(requestLogger);
app.use(express.json({ limit: "10kb" }));

// Authentication routes (/api/auth/* through Nginx)
app.use("/auth", authRoutes);

// Banking routes (/api/accounts/* through Nginx)
app.use("/accounts", accountRoutes);

// Frontend-shaped payment and history routes (/api/transactions/* through Nginx)
app.use("/transactions", require("./routes/clientApi"));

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

// Unknown routes
app.use((req, res) => res.status(404).json({ error: "Not found" }));

// Central error handler: log details, return a generic message
app.use((error, req, res, next) => {
    const status = error.status && error.status < 500 ? error.status : 500;
    if (status === 500) log("error", "unhandled_error", { message: error.message });
    res.status(status).json({ error: status === 500 ? "Internal server error" : "Invalid request" });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Backend running on port ${PORT}`);
});
