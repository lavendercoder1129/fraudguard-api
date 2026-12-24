require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");
const { normalizeEmail, hashPassword } = require("../services/auth.service");

async function createAdmin() {
  try {
    const email = normalizeEmail(process.env.ADMIN_EMAIL);
    const passwordHash = await hashPassword(process.env.ADMIN_PASSWORD);
    await connectDB();
    await User.init();

    if (await User.exists({ role: "admin" })) {
      throw new Error("An administrator already exists. Use the authenticated user creation endpoint.");
    }

    await User.create({ email, passwordHash, role: "admin" });
    console.log("Administrator created successfully.");
  } catch (error) {
    console.error("Could not create administrator:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
