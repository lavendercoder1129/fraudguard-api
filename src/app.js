const express = require("express");

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "fraudguard-api",
    timestamp: new Date().toISOString()
  });
});

module.exports = app;