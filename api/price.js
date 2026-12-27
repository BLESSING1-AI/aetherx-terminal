/** Live quotes — Yahoo first, Coinbase/Twelve fallback */
var universe = require("../lib/universe");
var SYMBOLS = universe.listSymbols();
var YAHOO_MAP = universe.yahooMap();
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
function biasFromPct(pct) {
  if (pct == null || isNaN(pct)) return "NEUTRAL";
  if (pct <= -0.08) return "SELL";
  if (pct >= 0.08) return "BUY";
  if (pct < -0.03) return "SELL";
  if (pct > 0.03) return "BUY";
  return "NEUTRAL";
}
async function fetchYahoo(our, ySym) {
  var url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(ySym) + "?interval=1m&range=1d&includePrePost=true";
  var r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!r.ok) throw new Error("Yahoo HTTP " + r.status);
  var j = await r.json();
  var result = j && j.chart && j.chart.result && j.chart.result[0];
  if (!result) throw new Error("Yahoo empty");
  var meta = result.meta || {};
  var price = meta.regularMarketPrice != null ? meta.regularMarketPrice : meta.postMarketPrice;
  if (price == null && result.indicators && result.indicators.quote && result.indicators.quote[0]) {
    var closes = result.indicators.quote[0].close || [];
    for (var i = closes.length - 1; i >= 0; i--) if (closes[i] != null) { price = closes[i]; break; }
  }
  if (!universe.plausible(our, price)) throw new Error("implausible");
  var prev = meta.chartPreviousClose != null ? meta.chartPreviousClose : meta.previousClose;
  var change = prev != null ? price - prev : null;
  var pct = prev && prev !== 0 ? (change / prev) * 100 : null;
  return { ok: true, price: price, prevClose: prev, change: change, pct: pct, bias: biasFromPct(pct), feed: ySym, source: "yahoo", status: "LIVE", ts: Date.now() };
}
module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(200).end();
  try {
    var q = req.query || {};
    var only = q.symbol ? String(q.symbol).toUpperCase().split(",") : null;
    var list = only ? only.filter(function (s) { return universe.isSupported(s); }) : SYMBOLS.slice(0, 12);
    if (!list.length) list = ["XAUUSD", "BTCUSD"];
    var quotes = {};
    await Promise.all(list.map(async function (sym) {
      try { quotes[sym] = await fetchYahoo(sym, YAHOO_MAP[sym]); } catch (e) {
        quotes[sym] = { ok: false, error: String(e.message || e), source: "none" };
      }
    }));
    var okCount = list.filter(function (s) { return quotes[s] && quotes[s].ok; }).length;
    if (!okCount) return res.status(502).json({ ok: false, error: "No valid quotes", quotes: quotes });
    return res.status(200).json({ ok: true, at: new Date().toISOString(), provider: "yahoo", symbols: list, quotes: quotes, note: "Reference only" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
