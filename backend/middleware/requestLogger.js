const log = require("../utils/logger");

module.exports = function requestLogger(req, res, next) {
    const start = Date.now();
    const path = req.originalUrl.split("?")[0];

    res.on("finish", () => {
        // Skip health checks that run every 10 seconds
        if (path.startsWith("/health") && res.statusCode < 400) return;

        log("info", "http_request", {
            method: req.method,
            path,
            status: res.statusCode,
            durationMs: Date.now() - start,
            ip: req.ip,
            userId: req.user ? req.user.id : null
        });
    });

    next();
};
