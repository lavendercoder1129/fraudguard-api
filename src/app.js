const express = require("express");
const transactionRoutes = require("./routes/transaction.routes");
const authRoutes = require("./routes/auth.routes");
const { authenticate } = require("./middleware/auth.middleware");
const { securityHeaders, createRateLimiter } = require("./middleware/security.middleware");
const {
  notFoundHandler,
  errorHandler,
} = require("./middleware/error.middleware");

const app = express();

app.disable("x-powered-by");
app.use(securityHeaders);
app.use("/api", createRateLimiter({ limit: 120, windowMs: 60_000 }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "fraudguard-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/transactions", authenticate, transactionRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
