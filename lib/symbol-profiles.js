/** Per asset-class / symbol strategy profiles — research defaults, not proven edge */
var DEFAULTS = {
  minConfidence: 75,
  minRR: 1.8,
  signalExpiryHours: 12,
  maxActiveSignals: 5
};

var CLASS_PROFILES = {
  metals: {
    preferred: ["smc", "crt", "trend"],
    enabled: ["smc", "crt", "trend", "volatility"],
    minConfidence: 75,
    minRR: 1.8,
    specialized: true
  },
  crypto: {
    preferred: ["volatility", "trend", "smc"],
    enabled: ["volatility", "trend", "smc", "session"],
    minConfidence: 75,
    minRR: 1.8,
    specialized: true
  },
  forex: {
    preferred: ["session", "smc", "mean_reversion"],
    enabled: ["session", "smc", "mean_reversion", "trend"],
    minConfidence: 75,
    minRR: 1.8
  },
  indices: {
    preferred: ["trend", "session", "smc"],
    enabled: ["trend", "session", "smc", "volatility"],
    minConfidence: 75,
    minRR: 1.8
  },
  energy: {
    preferred: ["volatility", "trend"],
    enabled: ["volatility", "trend", "mean_reversion"],
    minConfidence: 78,
    minRR: 1.8
  },
  stocks: {
    preferred: ["trend", "mean_reversion"],
    enabled: ["trend", "mean_reversion", "volatility"],
    minConfidence: 78,
    minRR: 1.8
  }
};

var SYMBOL_OVERRIDES = {
  XAUUSD: { preferred: ["smc", "crt", "trend"], specialized: true, label: "Gold specialist" },
  BTCUSD: { preferred: ["volatility", "smc", "trend"], specialized: true, label: "Bitcoin specialist" }
};

function getProfile(symbol, category) {
  var base = Object.assign({}, DEFAULTS, CLASS_PROFILES[category] || CLASS_PROFILES.forex);
  var ov = SYMBOL_OVERRIDES[String(symbol || "").toUpperCase()];
  if (ov) base = Object.assign({}, base, ov);
  return base;
}

module.exports = { getProfile: getProfile, DEFAULTS: DEFAULTS, CLASS_PROFILES: CLASS_PROFILES };
