/**
 * Closed-candle walk-forward style backtest (research only).
 * No look-ahead: signal at bar i uses only bars 0..i inclusive as closed.
 * Simple TP/SL hit model with optional spread cost in price units.
 */
var indicators = require("./indicators");
var structure = require("./structure");

function runBacktest(candles, opts) {
  opts = opts || {};
  var minBars = opts.minBars || 50;
  var minConfidence = opts.minConfidence || 75;
  var minRR = opts.minRR || 1.8;
  var spread = opts.spread || 0;
  var strategy = opts.strategy || "trend";

  if (!candles || candles.length < minBars + 10) {
    return {
      ok: false,
      error: "INSUFFICIENT_HISTORY",
      trades: [],
      stats: null,
      note: "Need more closed candles"
    };
  }

  var trades = [];
  var step = opts.step || 5;

  for (var i = minBars; i < candles.length - 3; i += step) {
    var window = candles.slice(0, i + 1);
    var ind = indicators.computeAll(window);
    if (!ind.ok || !ind.atr || ind.ema9 == null) continue;

    var dir = null;
    var conf = 0;

    if (strategy === "trend" || strategy === "auto") {
      if (ind.ema9 > ind.ema21 && ind.ema21 > ind.ema50 && ind.close > ind.ema21) {
        dir = "BUY";
        conf = 60;
      } else if (ind.ema9 < ind.ema21 && ind.ema21 < ind.ema50 && ind.close < ind.ema21) {
        dir = "SELL";
        conf = 60;
      }
    }
    if (strategy === "mean_reversion" || (strategy === "auto" && !dir)) {
      if (ind.rsi != null && ind.rsi <= 30) {
        dir = "BUY";
        conf = 55;
      } else if (ind.rsi != null && ind.rsi >= 70) {
        dir = "SELL";
        conf = 55;
      }
    }
    if (strategy === "smc") {
      var st = structure.analyzeStructure(window);
      if (st.ok && st.bias === "BULLISH") {
        dir = "BUY";
        conf = 58;
      } else if (st.ok && st.bias === "BEARISH") {
        dir = "SELL";
        conf = 58;
      }
    }

    if (!dir || conf < minConfidence - 15) continue;

    var entry = ind.close + (dir === "BUY" ? spread / 2 : -spread / 2);
    var slDist = ind.atr * 1.2;
    var sl = dir === "BUY" ? entry - slDist : entry + slDist;
    var tp = dir === "BUY" ? entry + slDist * 2 : entry - slDist * 2;
    var rr = Math.abs(tp - entry) / Math.abs(entry - sl);
    if (rr < minRR) continue;

    var outcome = "OPEN";
    var exitPrice = null;
    var barsHeld = 0;
    for (var j = i + 1; j < Math.min(candles.length, i + 30); j++) {
      barsHeld++;
      var bar = candles[j];
      if (dir === "BUY") {
        if (bar.low <= sl) {
          outcome = "LOSS";
          exitPrice = sl;
          break;
        }
        if (bar.high >= tp) {
          outcome = "WIN";
          exitPrice = tp;
          break;
        }
      } else {
        if (bar.high >= sl) {
          outcome = "LOSS";
          exitPrice = sl;
          break;
        }
        if (bar.low <= tp) {
          outcome = "WIN";
          exitPrice = tp;
          break;
        }
      }
    }
    if (outcome === "OPEN") {
      exitPrice = candles[Math.min(candles.length - 1, i + barsHeld)].close;
      outcome = dir === "BUY" ? (exitPrice > entry ? "WIN" : "LOSS") : exitPrice < entry ? "WIN" : "LOSS";
    }

    var rMultiple =
      dir === "BUY"
        ? (exitPrice - entry) / Math.abs(entry - sl)
        : (entry - exitPrice) / Math.abs(entry - sl);

    trades.push({
      barIndex: i,
      time: candles[i].time,
      direction: dir,
      entry: entry,
      sl: sl,
      tp: tp,
      exit: exitPrice,
      outcome: outcome,
      rMultiple: rMultiple,
      barsHeld: barsHeld,
      strategy: strategy,
      confidence: conf
    });
  }

  var closed = trades.filter(function (t) {
    return t.outcome === "WIN" || t.outcome === "LOSS";
  });
  var wins = closed.filter(function (t) {
    return t.outcome === "WIN";
  }).length;
  var losses = closed.length - wins;
  var sumR = closed.reduce(function (a, t) {
    return a + (t.rMultiple || 0);
  }, 0);
  var avgR = closed.length ? sumR / closed.length : 0;
  var winRate = closed.length ? wins / closed.length : 0;
  var grossWin = closed
    .filter(function (t) {
      return t.rMultiple > 0;
    })
    .reduce(function (a, t) {
      return a + t.rMultiple;
    }, 0);
  var grossLoss = Math.abs(
    closed
      .filter(function (t) {
        return t.rMultiple < 0;
      })
      .reduce(function (a, t) {
        return a + t.rMultiple;
      }, 0)
  );
  var profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;

  var equity = 0;
  var peak = 0;
  var maxDd = 0;
  closed.forEach(function (t) {
    equity += t.rMultiple;
    if (equity > peak) peak = equity;
    var dd = peak - equity;
    if (dd > maxDd) maxDd = dd;
  });

  return {
    ok: true,
    researchOnly: true,
    note: "Illustrative closed-candle simulation with simplified fills. Not live performance. Includes optional spread. Not validated for production promotion.",
    trades: trades.slice(-40),
    tradeCount: trades.length,
    stats: {
      sampleSize: closed.length,
      wins: wins,
      losses: losses,
      winRate: winRate,
      avgR: avgR,
      expectancyR: avgR,
      profitFactor: profitFactor,
      maxDrawdownR: maxDd,
      sumR: sumR
    },
    params: {
      strategy: strategy,
      minConfidence: minConfidence,
      minRR: minRR,
      spread: spread,
      step: step
    }
  };
}

module.exports = { runBacktest: runBacktest };
