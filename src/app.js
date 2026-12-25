const express = require("express");
const mongoose = require("mongoose");
const swaggerUi = require("swagger-ui-express");
const openapi = require("../docs/openapi.json");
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

// Readiness reflects the connection used by protected database operations.
app.get("/ready", (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  return res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    service: "fraudguard-api",
    database: ready ? "connected" : "unavailable"
  });
});

// Public documentation; protected operations still require a valid bearer token.
app.get("/openapi.json", (req, res) => res.json(openapi));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(null, {
  customSiteTitle: "FraudGuard API Documentation",
  swaggerOptions: {
    url: "/openapi.json",
    persistAuthorization: false,
    validatorUrl: null
  }
}));

app.use("/api/auth", authRoutes);
app.use("/api/transactions", authenticate, transactionRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
