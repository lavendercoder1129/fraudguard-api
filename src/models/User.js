const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254
  },
  passwordHash: { type: String, required: true, select: false },
  role: {
    type: String,
    enum: ["admin", "analyst"],
    default: "analyst",
    required: true
  },
  active: { type: Boolean, default: true }
}, {
  timestamps: true,
  toJSON: {
    transform(doc, result) {
      delete result.passwordHash;
      return result;
    }
  }
});

module.exports = mongoose.model("User", userSchema);
