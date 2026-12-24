const { randomBytes, createHash, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const { ApiError } = require("../middleware/error.middleware");

const deriveKey = promisify(scrypt);
// OWASP scrypt configuration: 32 MiB memory with p=3.
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_DURATION_MS = 60 * 60 * 1000;
const DUMMY_HASH = "scrypt:" + "0".repeat(32) + ":" + "0".repeat(128);

function normalizeEmail(value) {
  if (typeof value !== "string") {
    throw new ApiError(400, "A valid email is required");
  }
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, "A valid email is required");
  }
  return email;
}

function validateNewPassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 15 ||
    password.length > 128 ||
    Buffer.byteLength(password) > 256
  ) {
    throw new ApiError(400, "Password must contain 15 to 128 characters and at most 256 bytes");
  }
}

async function hashPassword(password) {
  validateNewPassword(password);
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, 64, options);
  return `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
}

async function verifyPassword(password, storedHash = DUMMY_HASH) {
  if (
    typeof password !== "string" ||
    !password.length ||
    password.length > 128 ||
    Buffer.byteLength(password) > 256
  ) {
    return false;
  }
  const validFormat = /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/.test(storedHash);
  const [, saltHex, keyHex] = (validFormat ? storedHash : DUMMY_HASH).split(":");
  const actual = await deriveKey(password, Buffer.from(saltHex, "hex"), 64, options);
  const matches = timingSafeEqual(actual, Buffer.from(keyHex, "hex"));
  return validFormat && matches;
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function createSessionToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS)
  };
}

function publicUser(user) {
  return { id: user._id, email: user.email, role: user.role };
}

module.exports = {
  normalizeEmail,
  hashPassword,
  verifyPassword,
  hashToken,
  createSessionToken,
  publicUser
};
