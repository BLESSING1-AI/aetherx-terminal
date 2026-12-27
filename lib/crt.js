function analyzeCRT(h1, m15, opts) {
  opts = opts || {};
  if (!h1 || h1.length < 10) return { ok: false, score: 0, summary: "Insufficient H1" };
  var slice = h1.slice(-24);
  var high = Math.max.apply(null, slice.map(function (c) { return c.high; }));
  var low = Math.min.apply(null, slice.map(function (c) { return c.low; }));
  var mid = (high + low) / 2;
  var close = h1[h1.length - 1].close;
  var direction = null;
  var phase = "RANGE";
  if (close > mid) { direction = "BUY"; phase = "PREMIUM_HOLD"; }
  if (close < mid) { direction = "SELL"; phase = "DISCOUNT_HOLD"; }
  var score = 8;
  if (m15 && m15.length > 5) {
    var mClose = m15[m15.length - 1].close;
    if (direction === "BUY" && mClose > mid) score += 4;
    if (direction === "SELL" && mClose < mid) score += 4;
  }
  return {
    ok: true,
    direction: direction,
    aligned: score >= 10,
    score: score,
    confirmation: score >= 10,
    summary: phase + " | mid " + mid.toFixed(2),
    explanation: "CRT range high/low from recent H1 window.",
    h1: { ok: true, rangeHigh: high, rangeLow: low, mid: mid, phase: phase, model: "SESSION_RANGE" }
  };
}
module.exports = { analyzeCRT: analyzeCRT };
