const express = require("express");
const transactionRoutes = require("./routes/transaction.routes");

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "fraudguard-api",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/transactions", transactionRoutes);

module.exports = app;
