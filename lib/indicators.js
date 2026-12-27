function ema(values, period) {
  if (!values || values.length < period) return null;
  var k = 2 / (period + 1);
  var e = values[0];
  for (var i = 1; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}
function rsi(closes, period) {
  period = period || 14;
  if (!closes || closes.length < period + 1) return null;
  var gains = 0, losses = 0;
  for (var i = closes.length - period; i < closes.length; i++) {
    var d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  if (losses === 0) return 100;
  var rs = gains / losses;
  return 100 - 100 / (1 + rs);
}
function atr(candles, period) {
  period = period || 14;
  if (!candles || candles.length < period + 1) return null;
  var trs = [];
  for (var i = 1; i < candles.length; i++) {
    var c = candles[i], p = candles[i - 1];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  var slice = trs.slice(-period);
  var sum = 0; for (var j = 0; j < slice.length; j++) sum += slice[j];
  return sum / slice.length;
}
function computeAll(candles) {
  if (!candles || candles.length < 30) return { ok: false };
  var closes = candles.map(function (c) { return c.close; });
  var macdLine = null, signal = null, hist = null;
  var ema12 = ema(closes, 12), ema26 = ema(closes, 26);
  if (ema12 != null && ema26 != null) {
    macdLine = ema12 - ema26;
    hist = macdLine;
  }
  return {
    ok: true,
    close: closes[closes.length - 1],
    ema9: ema(closes, 9),
    ema21: ema(closes, 21),
    ema50: ema(closes, 50),
    rsi: rsi(closes, 14),
    atr: atr(candles, 14),
    macd: { hist: hist, line: macdLine, signal: signal }
  };
}
module.exports = { computeAll: computeAll, ema: ema, rsi: rsi, atr: atr };
