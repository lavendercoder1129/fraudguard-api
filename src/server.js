require("dotenv").config();

const mongoose = require("mongoose");
const app = require("./app");
const connectDB = require("./config/db");
const User = require("./models/User");
const Session = require("./models/Session");

const PORT = process.env.PORT || 3000;
let server;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Shutting down:", signal);

  const deadline = setTimeout(() => {
    console.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10_000);
  deadline.unref();

  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await mongoose.disconnect();
  } catch (error) {
    console.error("Shutdown failed:", error.message);
    process.exitCode = 1;
  } finally {
    clearTimeout(deadline);
  }
}

async function startServer() {
  try {
    await connectDB();
    await Promise.all([User.init(), Session.init()]);

    server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`FraudGuard API listening on port ${PORT}`);
    });
    server.on("error", (error) => {
      console.error("HTTP server error:", error.message);
      process.exitCode = 1;
      void shutdown("HTTP server error");
    });
    process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
    process.on("SIGINT", () => { void shutdown("SIGINT"); });
  } catch (error) {
    console.error("Failed to start the API:", error.message);
    await mongoose.disconnect();
    process.exitCode = 1;
  }
}

startServer();
