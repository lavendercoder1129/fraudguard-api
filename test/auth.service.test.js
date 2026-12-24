const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  hashPassword,
  verifyPassword,
  createSessionToken,
  hashToken,
  normalizeEmail
} = require("../src/services/auth.service");

test("password hashes use unique salts and verify the correct password", async () => {
  const password = "a long test passphrase";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.match(first, /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("wrong password", first), false);
});

test("short passwords and invalid emails are rejected", async () => {
  await assert.rejects(hashPassword("short"), /15 to 128/);
  assert.throws(() => normalizeEmail("invalid"), /valid email/);
  assert.equal(normalizeEmail(" TEST@EXAMPLE.TEST "), "test@example.test");
});

test("session tokens are random and hashed for storage", () => {
  const first = createSessionToken();
  const second = createSessionToken();
  assert.notEqual(first.token, second.token);
  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.equal(first.tokenHash, hashToken(first.token));
  assert.notEqual(first.token, first.tokenHash);
  assert.ok(first.expiresAt.getTime() > Date.now());
});
