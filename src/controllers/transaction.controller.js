const Transaction = require("../models/Transaction");
const { assessTransaction } = require("../services/riskScoring.service");

async function createTransaction(req, res) {
  try {
    const {
      customerRef,
      amount,
      currency,
      merchantCategory,
      country,
      channel,
      transactionTime
    } = req.body;

    const transactionInput = {
      customerRef,
      amount,
      currency,
      merchantCategory,
      country,
      channel,
      transactionTime
    };

    const riskAssessment = assessTransaction(transactionInput);

    const transaction = await Transaction.create({
      ...transactionInput,
      riskAssessment
    });

    return res.status(201).json({
      success: true,
      data: transaction
    });
  } catch (error) {
    if (
      error.name === "ValidationError" ||
      error.name === "CastError"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction data",
        details: error.message
      });
    }

    console.error("Failed to create transaction:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create transaction"
    });
  }
}

module.exports = { createTransaction };
