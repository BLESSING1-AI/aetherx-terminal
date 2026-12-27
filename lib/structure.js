function swingPoints(candles, left, right) {
  left = left || 2; right = right || 2;
  var swings = [];
  for (var i = left; i < candles.length - right; i++) {
    var isHigh = true, isLow = true;
    for (var j = 1; j <= left; j++) {
      if (candles[i].high <= candles[i - j].high) isHigh = false;
      if (candles[i].low >= candles[i - j].low) isLow = false;
    }
    for (var k = 1; k <= right; k++) {
      if (candles[i].high <= candles[i + k].high) isHigh = false;
      if (candles[i].low >= candles[i + k].low) isLow = false;
    }
    if (isHigh) swings.push({ type: "H", price: candles[i].high, index: i });
    if (isLow) swings.push({ type: "L", price: candles[i].low, index: i });
  }
  return swings;
}
function detectFvgs(candles) {
  var fvgs = [];
  for (var i = 2; i < candles.length; i++) {
    var a = candles[i - 2], c = candles[i];
    if (c.low > a.high) fvgs.push({ type: "BULLISH_FVG", top: c.low, bottom: a.high, status: "ACTIVE" });
    if (c.high < a.low) fvgs.push({ type: "BEARISH_FVG", top: a.low, bottom: c.high, status: "ACTIVE" });
  }
  return fvgs.slice(-20);
}
function analyzeStructure(candles) {
  if (!candles || candles.length < 20) return { ok: false };
  var swings = swingPoints(candles);
  var bias = "NEUTRAL";
  if (swings.length >= 2) {
    var last = swings[swings.length - 1];
    var prev = swings[swings.length - 2];
    if (last.type === "H" && last.price > prev.price) bias = "BULLISH";
    if (last.type === "L" && last.price < prev.price) bias = "BEARISH";
  }
  var close = candles[candles.length - 1].close;
  var mid = candles.slice(-20).reduce(function (s, c) { return s + c.close; }, 0) / 20;
  if (bias === "NEUTRAL") bias = close >= mid ? "BULLISH" : "BEARISH";
  return {
    ok: true,
    bias: bias,
    bos: null,
    choch: null,
    swings: swings.slice(-10),
    activeFvgs: detectFvgs(candles).filter(function (f) { return f.status === "ACTIVE"; }),
    equalLevels: []
  };
}
module.exports = { analyzeStructure: analyzeStructure };
