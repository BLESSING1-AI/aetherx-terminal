var indicators = require("./indicators");
var structure = require("./structure");
var crtLib = require("./crt");
var universe = require("./universe");
var MIN_CONFIDENCE = 75;
var MIN_RR = 1.8;
function buildLevels(dir, entry, atr) {
  if (!entry || !atr || atr <= 0) return null;
  var slDist = atr * 1.2;
  var sl, tp1, tp2, tp3;
  if (dir === "BUY") { sl = entry - slDist; tp1 = entry + slDist; tp2 = entry + slDist * 2; tp3 = entry + slDist * 3; }
  else { sl = entry + slDist; tp1 = entry - slDist; tp2 = entry - slDist * 2; tp3 = entry - slDist * 3; }
  var rr1 = Math.abs(tp1 - entry) / Math.abs(entry - sl);
  if (rr1 < MIN_RR) return null;
  return { entry: entry, sl: sl, tp1: tp1, tp2: tp2, tp3: tp3, rr1: rr1 };
}
function analyze(data) {
  var symbol = String(data.symbol || "").toUpperCase();
  if (!universe.isSupported(symbol)) return { decision: "NO_TRADE", reason: "UNSUPPORTED_INSTRUMENT", symbol: symbol };
  var h4 = data.h4Candles || [], h1 = data.h1Candles || [], m15 = data.m15Candles || [];
  if (h4.length < 30 || h1.length < 30 || m15.length < 20) {
    return { decision: "NO_TRADE", reason: "INSUFFICIENT_HISTORY" };
  }
  var h4Struct = structure.analyzeStructure(h4);
  var h1Struct = structure.analyzeStructure(h1);
  var m15Ind = indicators.computeAll(m15);
  var crt = crtLib.analyzeCRT(h1, m15);
  var dir = h4Struct.ok ? (h4Struct.bias === "BULLISH" ? "BUY" : h4Struct.bias === "BEARISH" ? "SELL" : null) : null;
  if (!dir && crt.ok && crt.direction) dir = crt.direction;
  if (!dir) return { decision: "NO_TRADE", reason: "NO_CLEAR_H4_DIRECTION", crt: crt };
  var confidence = 40;
  if (h4Struct.ok) confidence += 15;
  if (h1Struct.ok && h1Struct.bias === (dir === "BUY" ? "BULLISH" : "BEARISH")) confidence += 12;
  if (crt.ok && crt.direction === dir) confidence += Math.min(crt.score || 0, 15);
  if (m15Ind.ok && m15Ind.rsi != null) {
    if (dir === "BUY" && m15Ind.rsi > 45 && m15Ind.rsi < 70) confidence += 8;
    if (dir === "SELL" && m15Ind.rsi < 55 && m15Ind.rsi > 30) confidence += 8;
  }
  confidence = Math.min(100, Math.round(confidence));
  if (confidence < MIN_CONFIDENCE) {
    return { decision: "NO_TRADE", reason: "CONFIDENCE_BELOW_THRESHOLD", confidence: confidence, direction: dir, minRequired: MIN_CONFIDENCE, crt: crt };
  }
  var levels = buildLevels(dir, m15Ind.ok ? m15Ind.close : null, m15Ind.ok ? m15Ind.atr : null);
  if (!levels) return { decision: "NO_TRADE", reason: "INVALID_LEVELS_OR_RR", confidence: confidence, direction: dir };
  return {
    decision: dir,
    symbol: symbol,
    confidence: confidence,
    entry: levels.entry,
    sl: levels.sl,
    tp1: levels.tp1,
    tp2: levels.tp2,
    tp3: levels.tp3,
    rr1: levels.rr1,
    crt: crt,
    explanation: dir + " " + symbol + " | conf " + confidence + " | RR " + levels.rr1.toFixed(2),
    strategyVersion: "AETHER_X_LIGHT_v1",
    createdAt: new Date().toISOString()
  };
}
module.exports = { analyze: analyze, MIN_CONFIDENCE: MIN_CONFIDENCE, MIN_RR: MIN_RR };
