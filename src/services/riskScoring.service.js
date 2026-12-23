function assessTransaction(transaction) {
  let score = 0;
  const reasons = [];

  if (transaction.amount >= 100000) {
    score += 50;
    reasons.push("Transaction amount is very high");
  } else if (transaction.amount >= 50000) {
    score += 30;
    reasons.push("Transaction amount is high");
  }

  if (transaction.channel === "online") {
    score += 10;
    reasons.push("Transaction was made through the online channel");
  }

  if (["crypto", "gift_cards"].includes(transaction.merchantCategory)) {
    score += 20;
    reasons.push("Merchant category needs additional review");
  }

  score = Math.min(score, 100);

  let level = "low";
  if (score >= 60) {
    level = "high";
  } else if (score >= 30) {
    level = "medium";
  }

  return {
    score,
    level,
    reasons,
    evaluatedAt: new Date()
  };
}

module.exports = { assessTransaction };
