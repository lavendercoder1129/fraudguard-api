const express = require("express");
const transactionRoutes = require("./routes/transaction.routes");
const {
  notFoundHandler,
  errorHandler,
} = require("./middleware/error.middleware");

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "fraudguard-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/transactions", transactionRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;