/** Yahoo Finance provider abstraction */
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

var INTERVAL = { M5: "5m", M15: "15m", H1: "60m", H4: "60m", D1: "1d" };
var RANGE = { M5: "5d", M15: "10d", H1: "60d", H4: "6mo", D1: "2y" };

async function fetchChart(yahooSymbol, tf) {
  var url =
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(yahooSymbol) +
    "?interval=" +
    (INTERVAL[tf] || "60m") +
    "&range=" +
    (RANGE[tf] || "1mo");
  var r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!r.ok) return { ok: false, error: "HTTP_" + r.status, provider: "yahoo" };
  var j = await r.json();
  var result = j && j.chart && j.chart.result && j.chart.result[0];
  if (!result || !result.timestamp) return { ok: false, error: "EMPTY", provider: "yahoo" };
  var q = result.indicators.quote[0];
  var candles = [];
  var lastTs = 0;
  for (var i = 0; i < result.timestamp.length; i++) {
    if (q.open[i] == null || q.close[i] == null) continue;
    lastTs = result.timestamp[i];
    candles.push({
      time: result.timestamp[i],
      open: q.open[i],
      high: q.high[i],
      low: q.low[i],
      close: q.close[i],
      volume: q.volume ? q.volume[i] : null
    });
  }
  if (!candles.length) return { ok: false, error: "NO_BARS", provider: "yahoo" };
  var ageSec = Math.floor(Date.now() / 1000) - lastTs;
  var stale = ageSec > (tf === "D1" ? 86400 * 3 : tf === "H4" ? 3600 * 12 : 3600 * 4);
  return {
    ok: true,
    candles: candles,
    provider: "yahoo",
    feed: yahooSymbol,
    lastBarTime: lastTs,
    ageSec: ageSec,
    stale: stale
  };
}

module.exports = { fetchChart: fetchChart, INTERVAL: INTERVAL, RANGE: RANGE };
