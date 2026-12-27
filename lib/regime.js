/** Market regime classifier — closed-candle based, no future data */
var indicators = require("./indicators");

function classify(candles) {
  if (!candles || candles.length < 40) {
    return { regime: "UNCERTAIN", score: 0, detail: "Insufficient history" };
  }
  var ind = indicators.computeAll(candles);
  if (!ind.ok) return { regime: "UNCERTAIN", score: 0, detail: "Indicators unavailable" };

  var closes = candles.map(function (c) { return c.close; });
  var last = closes[closes.length - 1];
  var ema21 = ind.ema21;
  var ema50 = ind.ema50;
  var atr = ind.atr;
  var atrPct = atr && last ? (atr / last) * 100 : null;

  var slope = 0;
  if (closes.length >= 20) {
    var a = closes[closes.length - 20];
    slope = a ? ((last - a) / a) * 100 : 0;
  }

  var rangeHigh = Math.max.apply(null, candles.slice(-20).map(function (c) { return c.high; }));
  var rangeLow = Math.min.apply(null, candles.slice(-20).map(function (c) { return c.low; }));
  var rangePct = last ? ((rangeHigh - rangeLow) / last) * 100 : 0;

  if (atrPct != null && atrPct >= 2.2) {
    return { regime: "HIGH_VOLATILITY", score: 70, atrPct: atrPct, slope: slope, detail: "Elevated ATR%" };
  }
  if (atrPct != null && atrPct <= 0.35) {
    return { regime: "LOW_VOLATILITY", score: 65, atrPct: atrPct, slope: slope, detail: "Compressed ATR%" };
  }
  if (ema21 != null && ema50 != null && last > ema21 && ema21 > ema50 && slope > 1.2) {
    return { regime: "STRONG_BULL", score: 75, atrPct: atrPct, slope: slope, detail: "EMA stack up + positive slope" };
  }
  if (ema21 != null && ema50 != null && last < ema21 && ema21 < ema50 && slope < -1.2) {
    return { regime: "STRONG_BEAR", score: 75, atrPct: atrPct, slope: slope, detail: "EMA stack down + negative slope" };
  }
  if (rangePct < 1.2 && Math.abs(slope) < 0.8) {
    return { regime: "RANGING", score: 70, atrPct: atrPct, slope: slope, rangePct: rangePct, detail: "Tight range / flat slope" };
  }
  return { regime: "UNCERTAIN", score: 40, atrPct: atrPct, slope: slope, detail: "Mixed conditions" };
}

module.exports = { classify: classify };
