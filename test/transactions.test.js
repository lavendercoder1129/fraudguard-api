const { test, before, after, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const app = require("../src/app");
const Transaction = require("../src/models/Transaction");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Session = require("../src/models/Session");
const token = "a".repeat(64);

beforeEach(() => {
  mock.method(Session, "findOne", async () => ({ _id: "session", userId: "user" }));
  mock.method(User, "findById", async () => ({
    _id: "user", email: "admin@example.test", role: "admin", active: true
  }));
});

afterEach(() => mock.restoreAll());

const id = "6b2bf294fc69727f57bd5a1f";
const path = "/api/transactions";
const input = {
  customerRef: "test_customer",
  amount: 60000,
  currency: "INR",
  merchantCategory: "electronics",
  country: "IN",
  channel: "online"
};
const existing = {
  _id: id,
  ...input,
  reviewStatus: "under_review",
  riskAssessment: { score: 40, level: "medium", reasons: [] }
};

let server;

before(async () => {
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

function request(method, url, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined :
      typeof body === "string" ? body : JSON.stringify(body);
    const req = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      method,
      path: url,
      headers: {
        Authorization: "Bearer " + token,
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
          assert.match(res.headers["content-type"], /application\/json/);
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (error) {
          reject(error);
        }
      });
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(new Error("HTTP request timed out")));
    req.end(payload);
  });
}

function expectError(response, status, message) {
  assert.equal(response.status, status);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, message);
}

// Validate data with the real Mongoose schema, without writing to MongoDB.
async function simulateCreate(data) {
  const document = new Transaction(data);
  await document.validate();
  return document;
}

test("GET /health returns service status", async () => {
  const result = await request("GET", "/health");
  assert.equal(result.status, 200);
  assert.equal(result.body.status, "ok");
  assert.equal(result.body.service, "fraudguard-api");
});

test("POST creates a transaction and computes its risk", async (t) => {
  t.mock.method(Transaction, "create", simulateCreate);
  const result = await request("POST", path, input);
  assert.equal(result.status, 201);
  assert.equal(result.body.success, true);
  assert.equal(result.body.data.riskAssessment.score, 40);
  assert.equal(result.body.data.riskAssessment.level, "medium");
  assert.equal(result.body.data.reviewStatus, "pending");
});

test("POST rejects a negative amount using real schema validation", async (t) => {
  t.mock.method(Transaction, "create", simulateCreate);
  const result = await request("POST", path, { ...input, amount: -1 });
  expectError(result, 400, "Invalid transaction data");
  assert.match(result.body.details, /amount/i);
});

test("POST rejects malformed JSON", async () => {
  const result = await request("POST", path, '{"amount":');
  expectError(result, 400, "Malformed JSON request body");
});

test("GET lists transactions, filters by date and risk, and paginates", async (t) => {
  const calls = {};
  const rows = [{ ...existing, amount: 120000 }];
  const find = t.mock.method(Transaction, "find", (filter) => {
    calls.filter = filter;
    return {
      sort(value) { calls.sort = value; return this; },
      skip(value) { calls.skip = value; return this; },
      limit(value) { calls.limit = value; return Promise.resolve(rows); }
    };
  });
  t.mock.method(Transaction, "countDocuments", async (filter) => {
    calls.countFilter = filter;
    return 5;
  });
  const result = await request("GET", path +
    "?page=2&limit=2&reviewStatus=under_review&riskLevel=high&country=IN" +
    "&from=2026-12-23T00:00:00.000Z&to=2026-12-24T00:00:00.000Z" +
    "&sortBy=amount&sortOrder=desc");
  assert.equal(result.status, 200);
  assert.equal(find.mock.callCount(), 1);
  assert.deepEqual(calls.filter, {
    reviewStatus: "under_review",
    "riskAssessment.level": "high",
    country: "IN",
    transactionTime: {
      $gte: new Date("2026-12-23T00:00:00.000Z"),
      $lte: new Date("2026-12-24T00:00:00.000Z")
    }
  });
  assert.deepEqual(calls.countFilter, calls.filter);
  assert.deepEqual(calls.sort, { amount: -1 });
  assert.equal(calls.skip, 2);
  assert.equal(calls.limit, 2);
  assert.deepEqual(result.body.data, rows);
  assert.deepEqual(result.body.pagination, { page: 2, limit: 2, total: 5, totalPages: 3 });
});

test("GET rejects invalid page, sort field, and date range", async () => {
  expectError(await request("GET", path + "?page=0"), 400,
    "page must be positive and limit must be between 1 and 100");
  const sort = await request("GET", path + "?sortBy=unknown");
  assert.equal(sort.status, 400);
  assert.match(sort.body.message, /sortBy must be one of/);
  expectError(await request("GET", path + "?from=not-a-date"), 400,
    "from must be a valid date");
  expectError(await request("GET", path + "?from=2026-12-24&to=2026-12-23"), 400,
    "from must be earlier than or equal to to");
});

test("GET by ID finds a transaction", async (t) => {
  const find = t.mock.method(Transaction, "findById", async () => existing);
  const result = await request("GET", path + "/" + id);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, existing);
  assert.deepEqual(find.mock.calls[0].arguments, [id]);
});

test("GET by ID rejects an invalid ID and missing transaction", async (t) => {
  const find = t.mock.method(Transaction, "findById", async () => null);
  expectError(await request("GET", path + "/invalid"), 400, "Invalid transaction ID");
  assert.equal(find.mock.callCount(), 0);
  expectError(await request("GET", path + "/" + id), 404, "Transaction not found");
});

test("PUT replaces supplied fields, resets review status, and recalculates risk", async (t) => {
  const update = t.mock.method(Transaction, "findByIdAndUpdate", async (key, data) =>
    ({ _id: key, ...data }));
  const result = await request("PUT", path + "/" + id, { ...input, amount: 120000 });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.reviewStatus, "pending");
  assert.equal(result.body.data.riskAssessment.score, 60);
  assert.deepEqual(update.mock.calls[0].arguments[2], { new: true, runValidators: true });
});

test("PATCH changes review status without recalculating risk", async (t) => {
  t.mock.method(Transaction, "findById", async () => existing);
  const update = t.mock.method(Transaction, "findByIdAndUpdate", async (key, data) =>
    ({ ...existing, ...data }));
  const result = await request("PATCH", path + "/" + id, { reviewStatus: "cleared" });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.reviewStatus, "cleared");
  assert.deepEqual(update.mock.calls[0].arguments[1], { reviewStatus: "cleared" });
  assert.deepEqual(result.body.data.riskAssessment, existing.riskAssessment);
});

test("PATCH updates amount and recalculates risk using existing fields", async (t) => {
  t.mock.method(Transaction, "findById", async () => existing);
  const update = t.mock.method(Transaction, "findByIdAndUpdate", async (key, data) =>
    ({ ...existing, ...data }));
  const result = await request("PATCH", path + "/" + id, { amount: 120000 });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.riskAssessment.score, 60);
  assert.equal(result.body.data.riskAssessment.level, "high");
  assert.equal(result.body.data.reviewStatus, "under_review");
  assert.deepEqual(update.mock.calls[0].arguments[2], { new: true, runValidators: true });
});

test("PATCH rejects unsupported and empty updates", async () => {
  const unsupported = await request("PATCH", path + "/" + id, { riskAssessment: {} });
  expectError(unsupported, 400, "Unsupported fields");
  assert.deepEqual(unsupported.body.fields, ["riskAssessment"]);
  expectError(await request("PATCH", path + "/" + id, {}), 400,
    "Provide at least one field to update");
});

test("PATCH returns 404 for a missing transaction", async (t) => {
  t.mock.method(Transaction, "findById", async () => null);
  expectError(await request("PATCH", path + "/" + id, { amount: 120000 }),
    404, "Transaction not found");
});

test("DELETE returns the deleted transaction ID", async (t) => {
  const remove = t.mock.method(Transaction, "findByIdAndDelete", async () => existing);
  const result = await request("DELETE", path + "/" + id);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { id });
  assert.deepEqual(remove.mock.calls[0].arguments, [id]);
});

test("DELETE returns 404 for a missing transaction", async (t) => {
  t.mock.method(Transaction, "findByIdAndDelete", async () => null);
  expectError(await request("DELETE", path + "/" + id), 404, "Transaction not found");
});

test("unknown routes use the JSON not-found handler", async () => {
  expectError(await request("GET", "/unknown"), 404, "Route GET /unknown not found");
});

test("Mongoose cast errors become 400 responses", async (t) => {
  t.mock.method(Transaction, "create", async () => {
    throw new mongoose.Error.CastError("Number", "bad", "amount");
  });
  expectError(await request("POST", path, input), 400, "Invalid transaction data");
});

test("duplicate key errors become 409 responses", async (t) => {
  // Simulate a MongoDB duplicate-key error to exercise the error middleware.
  t.mock.method(Transaction, "create", async () => {
    throw Object.assign(new Error("duplicate key"), { code: 11000 });
  });
  expectError(await request("POST", path, input), 409,
    "A record with this value already exists");
});

test("unexpected errors return a generic 500 response", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(Transaction, "findById", async () => {
    throw new Error("private database details");
  });
  const result = await request("GET", path + "/" + id);
  expectError(result, 500, "Internal server error");
  assert.equal(Object.hasOwn(result.body, "details"), false);
});
