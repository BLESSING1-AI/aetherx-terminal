/** Chart analysis + multi-strategy signal engine */
var universe = require("../lib/universe");
var signalEngine = require("../lib/signal-engine");
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
var YAHOO_MAP = universe.yahooMap();
var YAHOO_INTERVAL = { M5: "5m", M15: "15m", H1: "60m", H4: "60m", D1: "1d" };
var YAHOO_RANGE = { M5: "5d", M15: "10d", H1: "1mo", H4: "3mo", D1: "1y" };

async function fetchYahoo(symbol, tf) {
  var ysym = YAHOO_MAP[symbol];
  if (!ysym) return { ok: false, error: "NO_MAP" };
  var url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(ysym) + "?interval=" + (YAHOO_INTERVAL[tf] || "60m") + "&range=" + (YAHOO_RANGE[tf] || "1mo");
  var r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) return { ok: false, error: "YAHOO_HTTP_" + r.status };
  var j = await r.json();
  var result = j && j.chart && j.chart.result && j.chart.result[0];
  if (!result || !result.timestamp) return { ok: false, error: "EMPTY" };
  var q = result.indicators.quote[0];
  var candles = [];
  for (var i = 0; i < result.timestamp.length; i++) {
    if (q.open[i] == null || q.close[i] == null) continue;
    candles.push({ time: result.timestamp[i], open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i] });
  }
  if (!candles.length) return { ok: false, error: "NO_BARS" };
  return { ok: true, candles: candles, source: "yahoo", feed: ysym };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  var started = Date.now();
  try {
    var symbol = String((req.query && req.query.symbol) || "XAUUSD").toUpperCase();
    var tf = String((req.query && req.query.tf) || "H1").toUpperCase();
    if (!universe.isSupported(symbol)) {
      return res.status(400).json({ ok: false, error: "UNSUPPORTED_SYMBOL", allowed: universe.listSymbols() });
    }
    var primary = await fetchYahoo(symbol, tf);
    if (!primary.ok || primary.candles.length < 30) {
      return res.status(200).json({
        ok: false,
        error: "FEED_UNAVAILABLE",
        detail: primary.error,
        symbol: symbol,
        tf: tf,
        note: "No reliable candles — not advertised as tradeable for this scan"
      });
    }
    var h1 = tf === "H1" ? primary : await fetchYahoo(symbol, "H1");
    var m15 = await fetchYahoo(symbol, "M15");
    var h4 = await fetchYahoo(symbol, "H4");
    var signal = signalEngine.buildSignal({
      symbol: symbol,
      h4Candles: h4.ok ? h4.candles : h1.ok ? h1.candles : primary.candles,
      h1Candles: h1.ok ? h1.candles : primary.candles,
      m15Candles: m15.ok ? m15.candles : primary.candles
    });
    var meta = universe.get(symbol);
    return res.status(200).json({
      ok: true,
      symbol: symbol,
      name: meta ? meta.name : symbol,
      category: meta ? meta.category : null,
      tf: tf,
      source: primary.source,
      feed: primary.feed,
      note: "Reference / delayed-capable public feed — confirm on broker",
      candleCount: primary.candles.length,
      lastPrice: primary.candles[primary.candles.length - 1].close,
      series: primary.candles,
      signal: signal,
      overlays: {
        levels:
          signal.decision === "BUY" || signal.decision === "SELL"
            ? { entry: signal.entry, sl: signal.sl, tp1: signal.tp1, tp2: signal.tp2, tp3: signal.tp3 }
            : null
      },
      durationMs: Date.now() - started,
      at: new Date().toISOString()
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
