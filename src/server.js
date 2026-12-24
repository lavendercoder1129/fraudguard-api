require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const User = require("./models/User");
const Session = require("./models/Session");

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await connectDB();
    await Promise.all([User.init(), Session.init()]);

    app.listen(PORT, () => {
      console.log(`FraudGuard API listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start the API:", error.message);
    process.exit(1);
  }
}

startServer();
