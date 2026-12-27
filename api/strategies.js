/** List strategy registry + profiles (no secrets) */
var registry = require("../lib/strategies/registry");
var profiles = require("../lib/symbol-profiles");
var universe = require("../lib/universe");

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  var symbol = req.query && req.query.symbol ? String(req.query.symbol).toUpperCase() : null;
  var meta = symbol ? universe.get(symbol) : null;
  var profile = meta ? profiles.getProfile(symbol, meta.category) : profiles.DEFAULTS;
  return res.status(200).json({
    ok: true,
    strategies: registry.list(),
    note: "All strategies ship in research/paper mode until independent validation.",
    profile: profile,
    symbol: symbol,
    at: new Date().toISOString()
  });
};
