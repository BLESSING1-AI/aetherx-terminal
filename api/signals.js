/**
 * Signal lifecycle API — serverless-safe.
 * Persistence is client-driven (localStorage) + optional POST of scan results for this session.
 * Returns schema for ACTIVE / PENDING / HISTORY / INVALIDATED.
 */
var universe = require("../lib/universe");
var signalEngine = require("../lib/signal-engine");
var yahoo = require("../lib/providers/yahoo");
var calendar = require("../lib/calendar-data");

// Ephemeral process memory (resets on cold start — primary store is client)
var MEM = { byId: {}, order: [] };

function uid() {
  return "sig_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

function normalizeStored(s) {
  var now = Date.now();
  var exp = s.expiresAt ? Date.parse(s.expiresAt) : now + 12 * 3600000;
  var status = s.status || "ACTIVE";
  if (status === "ACTIVE" && exp < now) status = "EXPIRED";
  return Object.assign({}, s, { status: status });
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    if (req.method === "POST") {
      var body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      if (body.action === "invalidate" && body.id && MEM.byId[body.id]) {
        MEM.byId[body.id].status = "INVALIDATED";
        MEM.byId[body.id].invalidatedAt = new Date().toISOString();
        return res.status(200).json({ ok: true, signal: MEM.byId[body.id] });
      }
      if (body.signal) {
        var id = uid();
        var row = normalizeStored(
          Object.assign({}, body.signal, {
            id: id,
            storedAt: new Date().toISOString()
          })
        );
        MEM.byId[id] = row;
        MEM.order.unshift(id);
        if (MEM.order.length > 200) {
          var drop = MEM.order.pop();
          delete MEM.byId[drop];
        }
        return res.status(200).json({ ok: true, signal: row });
      }
      return res.status(400).json({ ok: false, error: "INVALID_BODY" });
    }

    // GET — optional live scan for one symbol
    var q = req.query || {};
    var symbol = q.symbol ? String(q.symbol).toUpperCase() : null;
    var live = q.live === "1" || q.live === "true";

    if (live && symbol) {
      if (!universe.isSupported(symbol)) {
        return res.status(400).json({ ok: false, error: "UNSUPPORTED" });
      }
      var meta = universe.get(symbol);
      var h1 = await yahoo.fetchChart(meta.yahoo, "H1");
      var m15 = await yahoo.fetchChart(meta.yahoo, "M15");
      var h4 = await yahoo.fetchChart(meta.yahoo, "H4");
      if (!h1.ok || h1.stale) {
        return res.status(200).json({
          ok: true,
          signal: {
            decision: "NO_TRADE",
            reason: h1.stale ? "STALE_DATA" : "FEED_UNAVAILABLE",
            symbol: symbol,
            status: "REJECTED"
          },
          newsWarnings: calendar.highImpactNear(symbol, 24)
        });
      }
      var signal = signalEngine.buildSignal({
        symbol: symbol,
        h4Candles: h4.ok ? h4.candles : h1.candles,
        h1Candles: h1.candles,
        m15Candles: m15.ok ? m15.candles : h1.candles
      });
      signal.newsWarnings = calendar.highImpactNear(symbol, 24);
      if (signal.newsWarnings && signal.newsWarnings.length && signal.decision !== "NO_TRADE") {
        signal.highImpactWarning = true;
        signal.confluences = (signal.confluences || []).concat(["High-impact event within 24h — size down or skip"]);
      }
      var id2 = uid();
      signal.id = id2;
      signal = normalizeStored(signal);
      if (signal.decision === "BUY" || signal.decision === "SELL") {
        MEM.byId[id2] = signal;
        MEM.order.unshift(id2);
      }
      return res.status(200).json({ ok: true, signal: signal, provider: h1.provider, stale: h1.stale });
    }

    var list = MEM.order.map(function (id) {
      return normalizeStored(MEM.byId[id]);
    });
    var filter = q.status ? String(q.status).toUpperCase() : null;
    if (filter) list = list.filter(function (s) {
      return s.status === filter;
    });
    if (symbol) list = list.filter(function (s) {
      return s.symbol === symbol;
    });

    return res.status(200).json({
      ok: true,
      signals: list,
      counts: {
        active: list.filter(function (s) {
          return s.status === "ACTIVE";
        }).length,
        expired: list.filter(function (s) {
          return s.status === "EXPIRED";
        }).length,
        invalidated: list.filter(function (s) {
          return s.status === "INVALIDATED";
        }).length
      },
      note: "Server memory is ephemeral on serverless. Client localStorage is the durable browser store.",
      at: new Date().toISOString()
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
};
