const { test } = require("node:test");
const assert = require("node:assert/strict");
const { assessTransaction } = require("../src/services/riskScoring.service");

const standard = {
  amount: 1000,
  channel: "pos",
  merchantCategory: "electronics"
};

const cases = [
  ["below the amount threshold", { amount: 49999 }, 0, "low", []],
  ["at the medium amount threshold", { amount: 50000 }, 30, "medium",
    ["Transaction amount is high"]],
  ["just below the high amount threshold", { amount: 99999 }, 30, "medium",
    ["Transaction amount is high"]],
  ["at the high amount threshold", { amount: 100000 }, 50, "medium",
    ["Transaction amount is very high"]],
  ["online channel", { channel: "online" }, 10, "low",
    ["Transaction was made through the online channel"]],
  ["crypto merchant", { merchantCategory: "crypto" }, 20, "low",
    ["Merchant category needs additional review"]],
  ["gift card merchant", { merchantCategory: "gift_cards" }, 20, "low",
    ["Merchant category needs additional review"]],
  ["high amount online", { amount: 120000, channel: "online" }, 60, "high",
    ["Transaction amount is very high", "Transaction was made through the online channel"]],
  ["all three risk rules", { amount: 120000, channel: "online", merchantCategory: "crypto" },
    80, "high", ["Transaction amount is very high", "Transaction was made through the online channel",
      "Merchant category needs additional review"]]
];

for (const [name, input, score, level, reasons] of cases) {
  test(name, () => {
    const before = Date.now();
    const actual = assessTransaction({ ...standard, ...input });
    assert.equal(actual.score, score);
    assert.equal(actual.level, level);
    assert.deepEqual(actual.reasons, reasons);
    assert.ok(actual.evaluatedAt instanceof Date);
    assert.ok(actual.evaluatedAt.getTime() >= before);
    assert.ok(actual.evaluatedAt.getTime() <= Date.now());
  });
}

test("risk evaluation does not mutate the input", () => {
  const input = Object.freeze({ ...standard });
  assessTransaction(input);
  assert.deepEqual(input, standard);
});
