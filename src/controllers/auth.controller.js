const User = require("../models/User");
const Session = require("../models/Session");
const { ApiError } = require("../middleware/error.middleware");
const {
  normalizeEmail,
  hashPassword,
  verifyPassword,
  createSessionToken,
  publicUser
} = require("../services/auth.service");

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = normalizeEmail(email);
    if (typeof password !== "string" || !password.length) {
      throw new ApiError(400, "Password is required");
    }

    const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");
    // Perform a password derivation even when the email is unknown.
    const matches = await verifyPassword(password, user?.passwordHash);
    if (!user || !user.active || !matches) {
      throw new ApiError(401, "Invalid email or password");
    }

    const { token, tokenHash, expiresAt } = createSessionToken();
    await Session.create({ tokenHash, userId: user._id, expiresAt });

    return res.status(200).json({
      success: true,
      data: { token, tokenType: "Bearer", expiresAt, user: publicUser(user) }
    });
  } catch (error) {
    return next(error);
  }
}

function me(req, res) {
  return res.status(200).json({ success: true, data: req.auth.user });
}

async function logout(req, res, next) {
  try {
    await Session.deleteOne({ _id: req.auth.sessionId });
    return res.status(200).json({ success: true, message: "Logged out successfully" });
  } catch (error) {
    return next(error);
  }
}

async function createUser(req, res, next) {
  try {
    const { email, password, role = "analyst" } = req.body || {};
    if (!["admin", "analyst"].includes(role)) {
      throw new ApiError(400, "Role must be admin or analyst");
    }

    const user = await User.create({
      email: normalizeEmail(email),
      passwordHash: await hashPassword(password),
      role
    });

    return res.status(201).json({ success: true, data: publicUser(user) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { login, me, logout, createUser };
