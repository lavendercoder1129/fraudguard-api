const express = require("express");
const {
  createTransaction,
  getTransactions,
  getTransactionById,
  replaceTransaction,
  updateTransaction
} = require("../controllers/transaction.controller");

const router = express.Router();

router.post("/", createTransaction);
router.get("/", getTransactions);
router.get("/:id", getTransactionById);
router.put("/:id", replaceTransaction);
router.patch("/:id", updateTransaction);

module.exports = router;
