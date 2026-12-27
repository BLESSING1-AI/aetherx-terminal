/** Modular strategy registry — research/paper mode until validated */
var indicators = require("../indicators");
var structure = require("../structure");
var crtLib = require("../crt");

function levelsFrom(dir, entry, atr, minRR) {
  if (!entry || !atr || atr <= 0) return null;
  var slDist = atr * 1.2;
  var sl = dir === "BUY" ? entry - slDist : entry + slDist;
  var tp1 = dir === "BUY" ? entry + slDist : entry - slDist;
  var tp2 = dir === "BUY" ? entry + slDist * 2 : entry - slDist * 2;
  var tp3 = dir === "BUY" ? entry + slDist * 3 : entry - slDist * 3;
  var rr1 = Math.abs(tp1 - entry) / Math.abs(entry - sl);
  if (rr1 < (minRR || 1.8)) return null;
  return { entry: entry, sl: sl, tp1: tp1, tp2: tp2, tp3: tp3, rr1: rr1 };
}

function noTrade(reason, extra) {
  return Object.assign({ decision: "NO_TRADE", reason: reason, confidence: 0 }, extra || {});
}

var STRATEGIES = {
  smc: {
    id: "smc",
    name: "Smart Money Concepts",
    description: "BOS/structure bias + FVG alignment",
    regimes: ["STRONG_BULL", "STRONG_BEAR", "RANGING", "UNCERTAIN"],
    researchOnly: true,
    run: function (ctx) {
      var h4s = structure.analyzeStructure(ctx.h4);
      var h1s = structure.analyzeStructure(ctx.h1);
      var m15i = indicators.computeAll(ctx.m15);
      if (!h4s.ok || !m15i.ok) return noTrade("SMC_DATA_WEAK");
      var dir = h4s.bias === "BULLISH" ? "BUY" : h4s.bias === "BEARISH" ? "SELL" : null;
      if (!dir) return noTrade("SMC_NO_H4_BIAS");
      var conf = 45;
      if (h1s.ok && h1s.bias === (dir === "BUY" ? "BULLISH" : "BEARISH")) conf += 15;
      if (h1s.activeFvgs && h1s.activeFvgs.length) conf += 10;
      if (m15i.rsi != null) {
        if (dir === "BUY" && m15i.rsi > 45 && m15i.rsi < 70) conf += 10;
        if (dir === "SELL" && m15i.rsi < 55 && m15i.rsi > 30) conf += 10;
      }
      conf = Math.min(100, conf);
      var lv = levelsFrom(dir, m15i.close, m15i.atr, ctx.minRR);
      if (!lv) return noTrade("SMC_RR_FAIL", { confidence: conf, direction: dir });
      if (conf < ctx.minConfidence) return noTrade("SMC_CONF_LOW", { confidence: conf, direction: dir });
      return Object.assign({ decision: dir, confidence: conf, strategy: "smc", confluences: ["H4 bias", "structure", "FVG/RSI check"] }, lv);
    }
  },
  trend: {
    id: "trend",
    name: "Trend continuation",
    description: "EMA stack + momentum pullback",
    regimes: ["STRONG_BULL", "STRONG_BEAR"],
    researchOnly: true,
    run: function (ctx) {
      var ind = indicators.computeAll(ctx.h1);
      if (!ind.ok || ind.ema9 == null || ind.ema21 == null || ind.ema50 == null) return noTrade("TREND_EMA_MISSING");
      var dir = null;
      if (ind.ema9 > ind.ema21 && ind.ema21 > ind.ema50 && ind.close > ind.ema21) dir = "BUY";
      if (ind.ema9 < ind.ema21 && ind.ema21 < ind.ema50 && ind.close < ind.ema21) dir = "SELL";
      if (!dir) return noTrade("TREND_NO_STACK");
      var conf = 50;
      if (ind.macd && ind.macd.hist != null) {
        if (dir === "BUY" && ind.macd.hist > 0) conf += 12;
        if (dir === "SELL" && ind.macd.hist < 0) conf += 12;
      }
      if (ctx.regime && ctx.regime.regime.indexOf(dir === "BUY" ? "BULL" : "BEAR") >= 0) conf += 15;
      conf = Math.min(100, conf);
      var lv = levelsFrom(dir, ind.close, ind.atr, ctx.minRR);
      if (!lv) return noTrade("TREND_RR_FAIL", { confidence: conf });
      if (conf < ctx.minConfidence) return noTrade("TREND_CONF_LOW", { confidence: conf, direction: dir });
      return Object.assign({ decision: dir, confidence: conf, strategy: "trend", confluences: ["EMA 9/21/50", "MACD hist"] }, lv);
    }
  },
  mean_reversion: {
    id: "mean_reversion",
    name: "Mean reversion",
    description: "RSI extremes in ranging regime",
    regimes: ["RANGING", "LOW_VOLATILITY"],
    researchOnly: true,
    run: function (ctx) {
      var ind = indicators.computeAll(ctx.h1);
      if (!ind.ok || ind.rsi == null) return noTrade("MR_RSI_MISSING");
      var dir = null;
      if (ind.rsi <= 30) dir = "BUY";
      if (ind.rsi >= 70) dir = "SELL";
      if (!dir) return noTrade("MR_RSI_NEUTRAL", { confidence: 40 });
      var conf = 55 + (dir === "BUY" ? Math.max(0, 30 - ind.rsi) : Math.max(0, ind.rsi - 70));
      conf = Math.min(90, Math.round(conf));
      var lv = levelsFrom(dir, ind.close, ind.atr, ctx.minRR);
      if (!lv) return noTrade("MR_RR_FAIL", { confidence: conf });
      if (conf < ctx.minConfidence) return noTrade("MR_CONF_LOW", { confidence: conf, direction: dir });
      return Object.assign({ decision: dir, confidence: conf, strategy: "mean_reversion", confluences: ["RSI extreme", "range regime"] }, lv);
    }
  },
  session: {
    id: "session",
    name: "Session breakout",
    description: "Range break relative to recent session window",
    regimes: ["LOW_VOLATILITY", "RANGING", "HIGH_VOLATILITY", "UNCERTAIN"],
    researchOnly: true,
    run: function (ctx) {
      var bars = ctx.h1;
      if (!bars || bars.length < 30) return noTrade("SESSION_HISTORY");
      var window = bars.slice(-16, -2);
      if (window.length < 8) return noTrade("SESSION_WINDOW");
      var hi = Math.max.apply(null, window.map(function (c) { return c.high; }));
      var lo = Math.min.apply(null, window.map(function (c) { return c.low; }));
      var last = bars[bars.length - 1];
      var ind = indicators.computeAll(bars);
      var dir = null;
      if (last.close > hi) dir = "BUY";
      if (last.close < lo) dir = "SELL";
      if (!dir) return noTrade("SESSION_NO_BREAK");
      var conf = 58;
      if (ind.ok && ind.atr) conf += 10;
      conf = Math.min(100, conf);
      var lv = levelsFrom(dir, last.close, ind.ok ? ind.atr : (hi - lo) * 0.3, ctx.minRR);
      if (!lv) return noTrade("SESSION_RR_FAIL", { confidence: conf });
      if (conf < ctx.minConfidence) return noTrade("SESSION_CONF_LOW", { confidence: conf, direction: dir });
      return Object.assign({ decision: dir, confidence: conf, strategy: "session", confluences: ["Session range break"] }, lv);
    }
  },
  volatility: {
    id: "volatility",
    name: "Volatility expansion",
    description: "ATR expansion after compression",
    regimes: ["HIGH_VOLATILITY", "LOW_VOLATILITY", "STRONG_BULL", "STRONG_BEAR"],
    researchOnly: true,
    run: function (ctx) {
      var ind = indicators.computeAll(ctx.h1);
      if (!ind.ok || !ind.atr) return noTrade("VOL_ATR_MISSING");
      var closes = ctx.h1.map(function (c) { return c.close; });
      var last = closes[closes.length - 1];
      var prev = closes[closes.length - 6];
      var dir = last > prev ? "BUY" : "SELL";
      var conf = 52;
      if (ctx.regime && ctx.regime.regime === "HIGH_VOLATILITY") conf += 12;
      if (ctx.regime && ctx.regime.regime === "LOW_VOLATILITY") conf += 8;
      conf = Math.min(100, conf);
      var lv = levelsFrom(dir, last, ind.atr, ctx.minRR);
      if (!lv) return noTrade("VOL_RR_FAIL", { confidence: conf });
      if (conf < ctx.minConfidence) return noTrade("VOL_CONF_LOW", { confidence: conf, direction: dir });
      return Object.assign({ decision: dir, confidence: conf, strategy: "volatility", confluences: ["ATR context", "short momentum"] }, lv);
    }
  },
  crt: {
    id: "crt",
    name: "Candle Range Theory",
    description: "H1 range position + M15 alignment",
    regimes: ["RANGING", "STRONG_BULL", "STRONG_BEAR", "UNCERTAIN"],
    researchOnly: true,
    run: function (ctx) {
      var crt = crtLib.analyzeCRT(ctx.h1, ctx.m15);
      if (!crt.ok || !crt.direction) return noTrade("CRT_NO_SETUP", { crt: crt });
      var ind = indicators.computeAll(ctx.m15);
      var conf = 40 + Math.min(crt.score || 0, 25);
      if (crt.aligned) conf += 10;
      conf = Math.min(100, Math.round(conf));
      var lv = levelsFrom(crt.direction, ind.ok ? ind.close : null, ind.ok ? ind.atr : null, ctx.minRR);
      if (!lv) return noTrade("CRT_RR_FAIL", { confidence: conf, crt: crt });
      if (conf < ctx.minConfidence) return noTrade("CRT_CONF_LOW", { confidence: conf, direction: crt.direction, crt: crt });
      return Object.assign({
        decision: crt.direction,
        confidence: conf,
        strategy: "crt",
        confluences: ["CRT range", crt.summary || ""],
        crt: crt
      }, lv);
    }
  }
};

function list() {
  return Object.keys(STRATEGIES).map(function (id) {
    var s = STRATEGIES[id];
    return { id: s.id, name: s.name, description: s.description, regimes: s.regimes, researchOnly: !!s.researchOnly };
  });
}

function get(id) {
  return STRATEGIES[id] || null;
}

function selectAndRun(ctx) {
  var enabled = ctx.enabledStrategies || Object.keys(STRATEGIES);
  var preferred = ctx.preferredStrategies || enabled;
  var regime = (ctx.regime && ctx.regime.regime) || "UNCERTAIN";
  var order = preferred.concat(enabled.filter(function (id) { return preferred.indexOf(id) < 0; }));
  var attempts = [];
  for (var i = 0; i < order.length; i++) {
    var id = order[i];
    if (enabled.indexOf(id) < 0) continue;
    var strat = STRATEGIES[id];
    if (!strat) continue;
    if (strat.regimes.indexOf(regime) < 0 && regime !== "UNCERTAIN") {
      attempts.push({ strategy: id, skipped: true, reason: "REGIME_MISMATCH" });
      continue;
    }
    var result = strat.run(ctx);
    attempts.push({ strategy: id, decision: result.decision, reason: result.reason, confidence: result.confidence });
    if (result.decision === "BUY" || result.decision === "SELL") {
      result.attempts = attempts;
      result.selectedStrategy = id;
      result.researchOnly = !!strat.researchOnly;
      result.strategyName = strat.name;
      return result;
    }
  }
  return noTrade("NO_STRATEGY_QUALIFIED", { attempts: attempts, regime: regime });
}

module.exports = { STRATEGIES: STRATEGIES, list: list, get: get, selectAndRun: selectAndRun };
