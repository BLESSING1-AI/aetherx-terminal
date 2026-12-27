/** Research backtest endpoint — closed candles only */
var universe = require("../lib/universe");
var yahoo = require("../lib/providers/yahoo");
var backtest = require("../lib/backtest");

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  try {
    var q = req.query || {};
    var symbol = String(q.symbol || "XAUUSD").toUpperCase();
    var strategy = String(q.strategy || "trend");
    var tf = String(q.tf || "H1").toUpperCase();
    if (!universe.isSupported(symbol)) {
      return res.status(400).json({ ok: false, error: "UNSUPPORTED_SYMBOL" });
    }
    var meta = universe.get(symbol);
    var feed = await yahoo.fetchChart(meta.yahoo, tf === "D1" ? "D1" : "H1");
    if (!feed.ok) return res.status(200).json({ ok: false, error: feed.error });
    var result = backtest.runBacktest(feed.candles, {
      strategy: strategy,
      minConfidence: Number(q.minConfidence) || 75,
      minRR: Number(q.minRR) || 1.8,
      spread: Number(q.spread) || 0,
      step: Number(q.step) || 5
    });
    return res.status(200).json(
      Object.assign({ symbol: symbol, tf: tf, provider: feed.provider, candleCount: feed.candles.length }, result)
    );
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
