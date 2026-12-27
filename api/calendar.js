var calendar = require("../lib/calendar-data");

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  var data = calendar.eventsAround(Date.now());
  var symbol = req.query && req.query.symbol ? String(req.query.symbol).toUpperCase() : null;
  var warnings = symbol ? calendar.highImpactNear(symbol, 48) : data.upcoming.slice(0, 8);
  return res.status(200).json({
    ok: true,
    upcoming: data.upcoming,
    recurring: data.recurring,
    warnings: warnings,
    note: data.note,
    at: new Date().toISOString()
  });
};
