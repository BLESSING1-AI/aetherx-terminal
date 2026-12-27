/**
 * High-impact Event Desk — NFP / CPI / PPI / FOMC style lean signals.
 * Uses live OHLC structure bias around the event window. Signal-only.
 */
var universe = require("../lib/universe");
var yahoo = require("../lib/providers/yahoo");
var structure = require("../lib/structure");
var indicators = require("../lib/indicators");
var calendar = require("../lib/calendar-data");

var EVENT_SYMBOLS = ["XAUUSD", "BTCUSD", "EURUSD", "NAS100", "USDJPY"];

function leanFromCandles(candles) {
  if (!candles || candles.length < 30) return { direction: "WAIT", confidence: 0, reason: "INSUFFICIENT_DATA" };
  var st = structure.analyzeStructure(candles);
  var ind = indicators.computeAll(candles);
  var dir = null;
  var conf = 45;
  if (st.ok && st.bias === "BULLISH") {
    dir = "BUY";
    conf += 18;
  } else if (st.ok && st.bias === "BEARISH") {
    dir = "SELL";
    conf += 18;
  }
  if (ind.ok && ind.ema9 != null && ind.ema21 != null) {
    if (ind.ema9 > ind.ema21 && dir === "BUY") conf += 10;
    if (ind.ema9 < ind.ema21 && dir === "SELL") conf += 10;
    if (!dir) {
      dir = ind.ema9 > ind.ema21 ? "BUY" : "SELL";
      conf += 8;
    }
  }
  if (ind.ok && ind.rsi != null) {
    if (dir === "BUY" && ind.rsi > 55) conf += 6;
    if (dir === "SELL" && ind.rsi < 45) conf += 6;
  }
  conf = Math.min(92, Math.round(conf));
  if (!dir) return { direction: "WAIT", confidence: conf, reason: "NO_CLEAR_LEAN", structure: st, indicators: ind.ok ? { rsi: ind.rsi, close: ind.close, atr: ind.atr } : null };

  var entry = ind.ok ? ind.close : candles[candles.length - 1].close;
  var atr = ind.ok && ind.atr ? ind.atr : entry * 0.002;
  var slDist = atr * 1.15;
  var levels =
    dir === "BUY"
      ? { entry: entry, sl: entry - slDist, tp1: entry + slDist, tp2: entry + slDist * 2, tp3: entry + slDist * 3 }
      : { entry: entry, sl: entry + slDist, tp1: entry - slDist, tp2: entry - slDist * 2, tp3: entry - slDist * 3 };

  return {
    direction: dir,
    confidence: conf,
    reason: st.ok ? "Structure " + st.bias + " + EMA lean" : "EMA lean",
    levels: levels,
    structureBias: st.ok ? st.bias : null,
    rsi: ind.ok ? ind.rsi : null
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    var q = req.query || {};
    var eventId = String(q.event || "auto");
    var cal = calendar.eventsAround(Date.now());
    var upcoming = cal.upcoming || [];
    var focus =
      eventId !== "auto"
        ? upcoming.filter(function (e) {
            return e.id === eventId || (e.name && e.name.toLowerCase().indexOf(eventId.toLowerCase()) >= 0);
          })[0] || upcoming[0]
        : upcoming[0];

    var symbols = EVENT_SYMBOLS.slice();
    if (focus && focus.symbolFocus && focus.symbolFocus.length) {
      symbols = focus.symbolFocus.filter(function (s) {
        return universe.isSupported(s);
      });
      if (!symbols.length) symbols = EVENT_SYMBOLS.slice();
    }

    var signals = [];
    for (var i = 0; i < symbols.length; i++) {
      var sym = symbols[i];
      var meta = universe.get(sym);
      if (!meta || !meta.yahoo) {
        signals.push({ symbol: sym, decision: "WAIT", reason: "NO_FEED" });
        continue;
      }
      var feed = await yahoo.fetchChart(meta.yahoo, "H1");
      if (!feed.ok || feed.stale) {
        signals.push({
          symbol: sym,
          name: meta.name,
          decision: "WAIT",
          reason: feed.stale ? "STALE_DATA" : feed.error || "FEED_FAIL"
        });
        continue;
      }
      var lean = leanFromCandles(feed.candles);
      signals.push({
        symbol: sym,
        name: meta.name,
        category: meta.category,
        decision: lean.direction === "WAIT" ? "WAIT" : lean.direction,
        confidence: lean.confidence,
        reason: lean.reason,
        entry: lean.levels ? lean.levels.entry : null,
        sl: lean.levels ? lean.levels.sl : null,
        tp1: lean.levels ? lean.levels.tp1 : null,
        tp2: lean.levels ? lean.levels.tp2 : null,
        tp3: lean.levels ? lean.levels.tp3 : null,
        structureBias: lean.structureBias,
        rsi: lean.rsi,
        eventDriven: true,
        researchOnly: true,
        disclaimer: "Event lean is a structure/momentum bias into the release — not a guaranteed outcome. Volatility can spike both ways."
      });
    }

    return res.status(200).json({
      ok: true,
      desk: "EVENT",
      event: focus
        ? {
            id: focus.id,
            name: focus.name,
            impact: focus.impact,
            at: focus.at,
            currency: focus.currency || "USD"
          }
        : { name: "Next high-impact USD window", impact: "HIGH" },
      upcoming: upcoming.slice(0, 6),
      signals: signals,
      note: "Event desk leans use H1 structure + EMA. Confirm official release time. Signal-only — no execution.",
      at: new Date().toISOString()
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
