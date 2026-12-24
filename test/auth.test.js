const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const app = require("../src/app");
const User = require("../src/models/User");
const Session = require("../src/models/Session");
const Transaction = require("../src/models/Transaction");
const { hashPassword, hashToken, verifyPassword } = require("../src/services/auth.service");

const token = "b".repeat(64);
const userId = "6b2bf294fc69727f57bd5a1f";
const sessionId = "6b2bf294fc69727f57bd5a20";
const account = { _id: userId, email: "admin@example.test", role: "admin", active: true };
const credentials = { email: account.email, password: "a long test passphrase" };
let server;
let passwordHash;

before(async () => {
  passwordHash = await hashPassword(credentials.password);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
  }
});

function request(method, path, body, bearer) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      method,
      path,
      headers: {
        ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
        ...(payload === undefined ? {} : {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload)
        })
      }
    }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (error) { reject(error); }
      });
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(new Error("HTTP request timed out")));
    req.end(payload);
  });
}

function mockSession(t, role = "admin", active = true) {
  const session = t.mock.method(Session, "findOne", async () => ({
    _id: sessionId,
    userId
  }));
  t.mock.method(User, "findById", async () => ({ ...account, role, active }));
  return session;
}

function mockAccountLookup(t, user) {
  const lookup = t.mock.method(User, "findOne", () => ({
    select: async () => user
  }));
  return lookup;
}

test("health stays public and security headers are present", async () => {
  const result = await request("GET", "/health");
  assert.equal(result.status, 200);
  assert.equal(result.headers["x-content-type-options"], "nosniff");
  assert.equal(result.headers["x-frame-options"], "DENY");
  assert.equal(result.headers["cache-control"], "no-store");
  assert.equal(result.headers["x-powered-by"], undefined);
});

test("transactions reject unauthenticated requests", async () => {
  const result = await request("GET", "/api/transactions");
  assert.equal(result.status, 401);
  assert.equal(result.headers["www-authenticate"], "Bearer");
  assert.equal(result.body.success, false);
});

test("malformed bearer tokens are rejected before database access", async (t) => {
  const find = t.mock.method(Session, "findOne", async () => null);
  const result = await request("GET", "/api/auth/me", undefined, "invalid");
  assert.equal(result.status, 401);
  assert.equal(find.mock.callCount(), 0);
});

test("unknown or expired sessions are rejected", async (t) => {
  const find = t.mock.method(Session, "findOne", async () => null);
  const result = await request("GET", "/api/auth/me", undefined, token);
  assert.equal(result.status, 401);
  const filter = find.mock.calls[0].arguments[0];
  assert.equal(filter.tokenHash, hashToken(token));
  assert.ok(filter.expiresAt.$gt instanceof Date);
  assert.ok(Math.abs(Date.now() - filter.expiresAt.$gt.getTime()) < 5000);
});

test("inactive accounts cannot use an existing session", async (t) => {
  mockSession(t, "analyst", false);
  const result = await request("GET", "/api/auth/me", undefined, token);
  assert.equal(result.status, 401);
});

test("valid login stores the token hash and returns a one-hour bearer token", async (t) => {
  const lookup = mockAccountLookup(t, { ...account, passwordHash });
  const create = t.mock.method(Session, "create", async (data) => data);
  const result = await request("POST", "/api/auth/login", credentials);
  assert.equal(result.status, 200);
  const data = result.body.data;
  assert.match(data.token, /^[a-f0-9]{64}$/);
  assert.equal(data.tokenType, "Bearer");
  assert.deepEqual(data.user, { id: userId, email: account.email, role: "admin" });
  const persisted = create.mock.calls[0].arguments[0];
  assert.equal(persisted.tokenHash, hashToken(data.token));
  assert.notEqual(persisted.tokenHash, data.token);
  assert.equal(persisted.userId, userId);
  assert.ok(Math.abs(persisted.expiresAt.getTime() - Date.now() - 3600000) < 5000);
  assert.equal(lookup.mock.calls[0].arguments[0].email, account.email);
});

test("wrong password and unknown account return the same error", async (t) => {
  let current = { ...account, passwordHash };
  t.mock.method(User, "findOne", () => ({ select: async () => current }));
  const create = t.mock.method(Session, "create", async () => {});
  const wrong = await request("POST", "/api/auth/login", {
    ...credentials,
    password: "wrong password"
  });
  current = null;
  const unknown = await request("POST", "/api/auth/login", credentials);
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
  assert.equal(create.mock.callCount(), 0);
});

test("GET /me returns only public account fields", async (t) => {
  mockSession(t, "analyst");
  const result = await request("GET", "/api/auth/me", undefined, token);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { id: userId, email: account.email, role: "analyst" });
});

test("analyst can read transactions", async (t) => {
  mockSession(t, "analyst");
  t.mock.method(Transaction, "findById", async () => ({ _id: userId }));
  const result = await request("GET", "/api/transactions/" + userId, undefined, token);
  assert.equal(result.status, 200);
});

test("analyst cannot delete transactions or create users", async (t) => {
  mockSession(t, "analyst");
  const remove = t.mock.method(Transaction, "findByIdAndDelete", async () => {});
  const create = t.mock.method(User, "create", async () => {});
  assert.equal((await request("DELETE", "/api/transactions/" + userId, undefined, token)).status, 403);
  assert.equal((await request("POST", "/api/auth/users", credentials, token)).status, 403);
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});

test("admin creates a user with hashed password and default analyst role", async (t) => {
  mockSession(t);
  const create = t.mock.method(User, "create", async (data) => ({ ...data, _id: userId }));
  const result = await request("POST", "/api/auth/users", {
    email: " NEW@example.test ",
    password: credentials.password
  }, token);
  assert.equal(result.status, 201);
  assert.deepEqual(result.body.data, { id: userId, email: "new@example.test", role: "analyst" });
  const stored = create.mock.calls[0].arguments[0];
  assert.equal(stored.password, undefined);
  assert.notEqual(stored.passwordHash, credentials.password);
  assert.equal(await verifyPassword(credentials.password, stored.passwordHash), true);
});

test("admin rejects invalid role and short password", async (t) => {
  mockSession(t);
  const create = t.mock.method(User, "create", async () => {});
  const badRole = await request("POST", "/api/auth/users", { ...credentials, role: "owner" }, token);
  const weak = await request("POST", "/api/auth/users", { ...credentials, password: "short" }, token);
  assert.equal(badRole.status, 400);
  assert.equal(weak.status, 400);
  assert.equal(create.mock.callCount(), 0);
});

test("logout invalidates the authenticated session", async (t) => {
  mockSession(t);
  const remove = t.mock.method(Session, "deleteOne", async () => ({ deletedCount: 1 }));
  const result = await request("POST", "/api/auth/logout", undefined, token);
  assert.equal(result.status, 200);
  assert.deepEqual(remove.mock.calls[0].arguments[0], { _id: sessionId });
});

test("oversized JSON requests are rejected", async () => {
  const result = await request("POST", "/api/auth/login", { email: "x".repeat(110000) });
  assert.equal(result.status, 413);
  assert.equal(result.body.message, "Request body is too large");
});

test("login requests are rate limited", async () => {
  // Three login attempts above used this same IP. Keep sending invalid requests
  // until the login limiter rejects it. No database operations are needed.
  let result;
  for (let i = 0; i < 11; i += 1) {
    result = await request("POST", "/api/auth/login", {});
    if (result.status === 429) break;
    assert.equal(result.status, 400);
  }
  assert.equal(result.status, 429);
  assert.ok(Number(result.headers["retry-after"]) > 0);
});
