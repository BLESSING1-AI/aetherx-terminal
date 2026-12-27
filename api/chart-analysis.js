/** Chart analysis + multi-strategy signal engine */
var universe = require("../lib/universe");
var signalEngine = require("../lib/signal-engine");
var yahoo = require("../lib/providers/yahoo");
var calendar = require("../lib/calendar-data");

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
    var meta = universe.get(symbol);
    var primary = await yahoo.fetchChart(meta.yahoo, tf);
    if (!primary.ok || primary.candles.length < 30) {
      return res.status(200).json({
        ok: false,
        error: "FEED_UNAVAILABLE",
        detail: primary.error,
        symbol: symbol,
        tf: tf,
        note: "No reliable candles"
      });
    }
    if (primary.stale) {
      return res.status(200).json({
        ok: false,
        error: "STALE_DATA",
        detail: "Last bar age " + primary.ageSec + "s",
        symbol: symbol,
        tf: tf
      });
    }
    var h1 = tf === "H1" ? primary : await yahoo.fetchChart(meta.yahoo, "H1");
    var m15 = await yahoo.fetchChart(meta.yahoo, "M15");
    var h4 = await yahoo.fetchChart(meta.yahoo, "H4");
    var signal = signalEngine.buildSignal({
      symbol: symbol,
      h4Candles: h4.ok ? h4.candles : h1.ok ? h1.candles : primary.candles,
      h1Candles: h1.ok ? h1.candles : primary.candles,
      m15Candles: m15.ok ? m15.candles : primary.candles
    });
    var warnings = calendar.highImpactNear(symbol, 24);
    if (warnings.length && signal.decision !== "NO_TRADE") {
      signal.highImpactWarning = true;
      signal.newsWarnings = warnings;
      signal.confluences = (signal.confluences || []).concat(["High-impact event within 24h"]);
    }
    return res.status(200).json({
      ok: true,
      symbol: symbol,
      name: meta.name,
      category: meta.category,
      tf: tf,
      source: primary.provider,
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
