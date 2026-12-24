const User = require("../models/User");
const Session = require("../models/Session");
const { hashToken, publicUser } = require("../services/auth.service");
const { ApiError } = require("./error.middleware");

function unauthorized(res, next) {
  res.set("WWW-Authenticate", "Bearer");
  return next(new ApiError(401, "Authentication required or session expired"));
}

async function authenticate(req, res, next) {
  try {
    const match = /^Bearer ([a-f0-9]{64})$/i.exec(req.get("Authorization") || "");
    if (!match) return unauthorized(res, next);

    const session = await Session.findOne({
      tokenHash: hashToken(match[1]),
      expiresAt: { $gt: new Date() }
    });
    if (!session) return unauthorized(res, next);

    const user = await User.findById(session.userId);
    if (!user || !user.active || !["admin", "analyst"].includes(user.role)) {
      return unauthorized(res, next);
    }

    req.auth = { user: publicUser(user), sessionId: session._id };
    return next();
  } catch (error) {
    return next(error);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.auth) return unauthorized(res, next);
    if (!roles.includes(req.auth.user.role)) {
      return next(new ApiError(403, "Insufficient permissions"));
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
