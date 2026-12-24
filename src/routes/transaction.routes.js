const express = require("express");
const {
  createTransaction,
  getTransactions,
  getTransactionById,
  deleteTransaction,
  replaceTransaction,
  updateTransaction,
} = require("../controllers/transaction.controller");

const { authorize } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/", createTransaction);
router.get("/", getTransactions);
router.get("/:id", getTransactionById);
router.put("/:id", replaceTransaction);
router.patch("/:id", updateTransaction);
router.delete("/:id", authorize("admin"), deleteTransaction);

module.exports = router;
