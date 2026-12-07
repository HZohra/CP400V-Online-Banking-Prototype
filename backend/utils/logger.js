// Structured JSON logs. Never pass passwords or tokens to this function.
function log(level, event, details = {}) {
    console.log(JSON.stringify({
        time: new Date().toISOString(),
        level,
        event,
        ...details
    }));
}

module.exports = log;
