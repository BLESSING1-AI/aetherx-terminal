/** Orchestrates regime → profile → strategy registry → full signal payload */
var universe = require("./universe");
var regimeLib = require("./regime");
var profiles = require("./symbol-profiles");
var registry = require("./strategies/registry");

function buildSignal(data) {
  var symbol = String(data.symbol || "").toUpperCase();
  var meta = universe.get(symbol);
  if (!meta) {
    return {
      decision: "NO_TRADE",
      reason: "UNSUPPORTED_INSTRUMENT",
      symbol: symbol,
      confidence: 0,
      status: "REJECTED"
    };
  }

  var h4 = data.h4Candles || [];
  var h1 = data.h1Candles || [];
  var m15 = data.m15Candles || [];
  if (h1.length < 40 || m15.length < 20) {
    return {
      decision: "NO_TRADE",
      reason: "INSUFFICIENT_OR_STALE_DATA",
      symbol: symbol,
      assetClass: meta.category,
      confidence: 0,
      status: "REJECTED",
      invalidation: "Insufficient historical candles"
    };
  }

  var regime = regimeLib.classify(h1);
  var profile = profiles.getProfile(symbol, meta.category);
  var ctx = {
    symbol: symbol,
    category: meta.category,
    h4: h4.length ? h4 : h1,
    h1: h1,
    m15: m15,
    regime: regime,
    minConfidence: profile.minConfidence,
    minRR: profile.minRR,
    enabledStrategies: profile.enabled,
    preferredStrategies: profile.preferred
  };

  var result = registry.selectAndRun(ctx);
  var now = new Date();
  var expiry = new Date(now.getTime() + (profile.signalExpiryHours || 12) * 3600 * 1000);

  var base = {
    symbol: symbol,
    assetClass: meta.category,
    name: meta.name,
    marketRegime: regime.regime,
    regimeDetail: regime.detail,
    multiTimeframe: {
      h4: h4.length ? "available" : "proxied_h1",
      h1: "available",
      m15: "available"
    },
    selectedStrategy: result.selectedStrategy || result.strategy || null,
    strategyName: result.strategyName || null,
    researchOnly: result.researchOnly !== false,
    createdAt: now.toISOString(),
    expiresAt: expiry.toISOString(),
    minConfidence: profile.minConfidence,
    minRR: profile.minRR,
    disclaimer: "Confidence is a model score, not a probability of profit. Research/paper signals until validated."
  };

  if (result.decision !== "BUY" && result.decision !== "SELL") {
    return Object.assign({}, base, {
      decision: "NO_TRADE",
      reason: result.reason || "NO_STRATEGY_QUALIFIED",
      confidence: result.confidence || 0,
      status: "NO_TRADE",
      attempts: result.attempts || [],
      invalidation: result.reason || "No strategy met regime, confidence and RR filters",
      explanation: "NO TRADE — " + (result.reason || "no qualified strategy") + " | regime " + regime.regime
    });
  }

  return Object.assign({}, base, {
    decision: result.decision,
    entry: result.entry,
    sl: result.sl,
    tp1: result.tp1,
    tp2: result.tp2,
    tp3: result.tp3,
    rr1: result.rr1,
    confidence: result.confidence,
    confluences: result.confluences || [],
    status: "ACTIVE",
    invalidation: result.decision === "BUY" ? "Close below SL or regime flip to strong bear" : "Close above SL or regime flip to strong bull",
    explanation: result.decision + " " + symbol + " via " + (result.strategyName || result.strategy) + " | conf " + result.confidence + " | RR " + (result.rr1 ? result.rr1.toFixed(2) : "—"),
    attempts: result.attempts || [],
    crt: result.crt || null
  });
}

module.exports = { buildSignal: buildSignal };
