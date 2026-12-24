const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true, select: false },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  expiresAt: { type: Date, required: true }
}, { timestamps: true });

// MongoDB removes expired sessions automatically. Authentication also checks
// the expiry directly, because TTL deletion is asynchronous.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Session", sessionSchema);
