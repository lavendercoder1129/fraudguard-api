const mongoose = require("mongoose");

const riskAssessmentSchema = new mongoose.Schema(
  {
    score: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    level: {
      type: String,
      enum: ["low", "medium", "high"],
      required: true
    },
    reasons: {
      type: [String],
      default: []
    },
    evaluatedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    customerRef: {
      type: String,
      required: true,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3
    },
    merchantCategory: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },
    country: {
      type: String,
      required: true,
      uppercase: true,
      minlength: 2,
      maxlength: 2
    },
    channel: {
      type: String,
      enum: ["online", "pos", "atm"],
      required: true
    },
    transactionTime: {
      type: Date,
      default: Date.now
    },
    riskAssessment: {
      type: riskAssessmentSchema,
      required: true
    },
    reviewStatus: {
      type: String,
      enum: ["pending", "under_review", "cleared", "confirmed_fraud"],
      default: "pending"
    }
  },
  { timestamps: true }
);

transactionSchema.index({ customerRef: 1, transactionTime: -1 });
transactionSchema.index({ reviewStatus: 1 });

module.exports = mongoose.model("Transaction", transactionSchema);
