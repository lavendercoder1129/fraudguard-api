const { ApiError } = require("./error.middleware");

function securityHeaders(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store"
  });
  next();
}

// Single-process fixed-window limit. The map is bounded and old entries
// are cleared periodically as requests arrive.
function createRateLimiter({ limit, windowMs, maxClients = 10000 }) {
  const clients = new Map();
  let nextCleanup = 0;

  return (req, res, next) => {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [key, entry] of clients) {
        if (entry.resetAt <= now) clients.delete(key);
      }
      nextCleanup = now + windowMs;
    }

    const key = req.ip || "unknown";
    let entry = clients.get(key);
    if (!entry || entry.resetAt <= now) {
      if (!entry && clients.size >= maxClients) {
        res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
        return next(new ApiError(429, "Too many requests"));
      }
      entry = { count: 0, resetAt: now + windowMs };
      clients.set(key, entry);
    }

    if (entry.count >= limit) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return next(new ApiError(429, "Too many requests"));
    }

    entry.count += 1;
    return next();
  };
}

module.exports = { securityHeaders, createRateLimiter };
