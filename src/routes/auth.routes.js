const express = require("express");
const { login, me, logout, createUser } = require("../controllers/auth.controller");
const { authenticate, authorize } = require("../middleware/auth.middleware");
const { createRateLimiter } = require("../middleware/security.middleware");

const router = express.Router();
const limitLogin = createRateLimiter({ limit: 10, windowMs: 60_000 });

router.post("/login", limitLogin, login);
router.get("/me", authenticate, me);
router.post("/logout", authenticate, logout);
router.post("/users", authenticate, authorize("admin"), createUser);

module.exports = router;
