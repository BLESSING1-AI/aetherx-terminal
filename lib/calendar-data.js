/** High-impact economic events — static reference calendar (UTC). Extend as needed. */
function eventsAround(nowMs) {
  var y = new Date(nowMs).getUTCFullYear();
  // Core recurring high-impact types (approximate schedule anchors for UI)
  var base = [
    { id: "nfp", name: "Non-Farm Payrolls", impact: "HIGH", currencies: ["USD"], typical: "First Friday 13:30 UTC" },
    { id: "cpi", name: "CPI", impact: "HIGH", currencies: ["USD"], typical: "Mid-month 13:30 UTC" },
    { id: "ppi", name: "PPI", impact: "HIGH", currencies: ["USD"], typical: "Around CPI week 13:30 UTC" },
    { id: "fomc", name: "FOMC Rate Decision", impact: "HIGH", currencies: ["USD"], typical: "~8x/year 19:00 UTC" },
    { id: "gdp", name: "GDP", impact: "HIGH", currencies: ["USD"], typical: "Quarterly" },
    { id: "retail", name: "Retail Sales", impact: "MEDIUM", currencies: ["USD"], typical: "Mid-month" },
    { id: "jobless", name: "Initial Jobless Claims", impact: "MEDIUM", currencies: ["USD"], typical: "Thursday 13:30 UTC" }
  ];

  // Concrete near-term anchors for late 2026 / early 2027 (illustrative schedule for UI warnings)
  var concrete = [
    { id: "cpi-2026-12", name: "US CPI", impact: "HIGH", currency: "USD", at: "2026-12-10T13:30:00.000Z", symbolFocus: ["XAUUSD", "EURUSD", "NAS100", "BTCUSD"] },
    { id: "ppi-2026-12", name: "US PPI", impact: "HIGH", currency: "USD", at: "2026-12-11T13:30:00.000Z", symbolFocus: ["XAUUSD", "US500"] },
    { id: "fomc-2026-12", name: "FOMC", impact: "HIGH", currency: "USD", at: "2026-12-17T19:00:00.000Z", symbolFocus: ["XAUUSD", "BTCUSD", "NAS100", "EURUSD"] },
    { id: "nfp-2027-01", name: "Non-Farm Payrolls", impact: "HIGH", currency: "USD", at: "2027-01-02T13:30:00.000Z", symbolFocus: ["XAUUSD", "EURUSD", "USDJPY", "NAS100"] },
    { id: "cpi-2027-01", name: "US CPI", impact: "HIGH", currency: "USD", at: "2027-01-14T13:30:00.000Z", symbolFocus: ["XAUUSD", "BTCUSD"] }
  ];

  var upcoming = concrete
    .map(function (e) {
      var t = Date.parse(e.at);
      return Object.assign({}, e, { ts: t, inMs: t - nowMs });
    })
    .filter(function (e) {
      return e.ts > nowMs - 3600000;
    })
    .sort(function (a, b) {
      return a.ts - b.ts;
    });

  return { recurring: base, upcoming: upcoming, year: y, note: "Reference calendar for warnings. Confirm exact times on an official economic calendar." };
}

function highImpactNear(symbol, withinHours) {
  withinHours = withinHours || 24;
  var now = Date.now();
  var data = eventsAround(now);
  var hits = data.upcoming.filter(function (e) {
    if (e.inMs < 0 || e.inMs > withinHours * 3600000) return false;
    if (!e.symbolFocus || !e.symbolFocus.length) return true;
    return e.symbolFocus.indexOf(String(symbol || "").toUpperCase()) >= 0 || e.currency === "USD";
  });
  return hits;
}

module.exports = { eventsAround: eventsAround, highImpactNear: highImpactNear };
