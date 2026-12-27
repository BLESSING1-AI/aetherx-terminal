var universe = require("../lib/universe");
var registry = require("../lib/strategies/registry");

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    ok: true,
    service: "aetherx-terminal",
    mode: "signal-only",
    symbols: universe.listSymbols().length,
    strategies: registry.list().length,
    execution: "DISABLED",
    at: new Date().toISOString()
  });
};
