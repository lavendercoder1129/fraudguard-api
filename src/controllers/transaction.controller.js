const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const { assessTransaction } = require("../services/riskScoring.service");

const riskInputFields = [
  "customerRef",
  "amount",
  "currency",
  "merchantCategory",
  "country",
  "channel",
  "transactionTime"
];

async function createTransaction(req, res) {
  try {
    const transactionInput = {};

    for (const field of riskInputFields) {
      if (req.body[field] !== undefined) {
        transactionInput[field] = req.body[field];
      }
    }

    const riskAssessment = assessTransaction(transactionInput);
    const transaction = await Transaction.create({
      ...transactionInput,
      riskAssessment
    });

    return res.status(201).json({ success: true, data: transaction });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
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

async function getTransactions(req, res) {
  try {
    const page = Number.parseInt(req.query.page || "1", 10);
    const limit = Number.parseInt(req.query.limit || "10", 10);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "page must be positive and limit must be between 1 and 100",
      });
    }

    const filter = {};
    const filterParams = {
      reviewStatus: "reviewStatus",
      riskLevel: "riskAssessment.level",
      country: "country",
    };

    for (const [queryParam, field] of Object.entries(filterParams)) {
      const value = req.query[queryParam];

      if (value !== undefined) {
        if (typeof value !== "string" || value.trim() === "") {
          return res.status(400).json({
            success: false,
            message: `${queryParam} must be a non-empty string`,
          });
        }

        filter[field] = value.trim();
      }
    }

  const from = req.query.from;
  const to = req.query.to;

  if (from !== undefined && typeof from !== "string") {
    return res.status(400).json({
      success: false,
      message: "from must be a valid date",
    });
  }

  if (to !== undefined && typeof to !== "string") {
    return res.status(400).json({
      success: false,
      message: "to must be a valid date",
    }); 
  }

  const fromDate = from === undefined ? undefined : new Date(from);
  const toDate = to === undefined ? undefined : new Date(to);

  if (fromDate && Number.isNaN(fromDate.getTime())) {
    return res.status(400).json({
      success: false,
      message: "from must be a valid date",
    });
  }

  if (toDate && Number.isNaN(toDate.getTime())) {
    return res.status(400).json({
      success: false,
      message: "to must be a valid date",
    });
  }

  if (fromDate && toDate && fromDate > toDate) {
    return res.status(400).json({
      success: false,
      message: "from must be earlier than or equal to to",
    });
  }

  if (fromDate || toDate) {
    filter.transactionTime = {};
    if (fromDate) {
      filter.transactionTime.$gte = fromDate;
    }
    if (toDate) {
      filter.transactionTime.$lte = toDate;
    }
  }
    const sortFields = {
      createdAt: "createdAt",
      updatedAt: "updatedAt",
      transactionTime: "transactionTime",
      amount: "amount",
      riskScore: "riskAssessment.score",
    };

    const sortBy = req.query.sortBy || "createdAt";
    const sortOrder = req.query.sortOrder || "desc";

    if (
      typeof sortBy !== "string" ||
      !Object.hasOwn(sortFields, sortBy)
    ) {
      return res.status(400).json({
        success: false,
        message: `sortBy must be one of: ${Object.keys(sortFields).join(", ")}`,
      });
    }

    if (!["asc", "desc"].includes(sortOrder)) {
      return res.status(400).json({
        success: false,
        message: "sortOrder must be asc or desc",
      });
    }

    const skip = (page - 1) * limit;
    const sortDirection = sortOrder === "asc" ? 1 : -1;

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ [sortFields[sortBy]]: sortDirection })
        .skip(skip)
        .limit(limit),
      Transaction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Failed to list transactions:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve transactions",
    });
  }
}

async function getTransactionById(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID"
      });
    }

    const transaction = await Transaction.findById(id);

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found"
      });
    }

    return res.status(200).json({ success: true, data: transaction });
  } catch (error) {
    console.error("Failed to retrieve transaction:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve transaction"
    });
  }
}
const deleteTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const transaction = await Transaction.findByIdAndDelete(id);

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Transaction deleted successfully",
      data: { id: transaction._id },
    });
  } catch (error) {
    next(error);
  }
};

async function replaceTransaction(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const transactionInput = {};
    for (const field of riskInputFields) {
      if (req.body[field] !== undefined) {
        transactionInput[field] = req.body[field];
      }
    }

    const riskAssessment = assessTransaction(transactionInput);
    const transaction = await Transaction.findByIdAndUpdate(
      id,
      {
        ...transactionInput,
        riskAssessment,
        reviewStatus: "pending",
      },
      { new: true, runValidators: true }
    );

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    return res.status(200).json({ success: true, data: transaction });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction data",
        details: error.message,
      });
    }

    console.error("Failed to replace transaction:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to replace transaction",
    });
  }
}

async function updateTransaction(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const allowedFields = [...riskInputFields, "reviewStatus"];
    const unknownFields = Object.keys(req.body).filter(
      (field) => !allowedFields.includes(field)
    );

    if (unknownFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Unsupported fields",
        fields: unknownFields,
      });
    }

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
    }

    const existing = await Transaction.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const riskInputsChanged = riskInputFields.some(
      (field) => updates[field] !== undefined
    );

    if (riskInputsChanged) {
      const mergedRiskInputs = {};

      for (const field of riskInputFields) {
        mergedRiskInputs[field] =
          updates[field] !== undefined ? updates[field] : existing[field];
      }

      updates.riskAssessment = assessTransaction(mergedRiskInputs);
    }

    const transaction = await Transaction.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    return res.status(200).json({ success: true, data: transaction });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction data",
        details: error.message,
      });
    }

    console.error("Failed to update transaction:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to update transaction",
    });
  }
}

module.exports = {
  createTransaction,
  getTransactions,
  getTransactionById,
  deleteTransaction,
  replaceTransaction,
  updateTransaction,
};