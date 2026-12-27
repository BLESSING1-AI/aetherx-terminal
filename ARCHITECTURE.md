# AETHER X Terminal — architecture & phases

## Phase 1 (complete)
- Strategy registry, regime classifier, symbol profiles, signal engine
- Multi-asset universe + stocks

## Phase 2 (complete)
- Signals tab filters: All / Active / No trade / Buy / Sell / History
- Signal detail drawer
- Per-symbol settings (min conf, min RR, enabled strategies) in localStorage
- Client signal history + optional POST `/api/signals`
- Watchlist independent of scan cache

## Phase 3 (complete — research only)
- `/api/backtest` closed-candle walk with simplified TP/SL
- Performance panel: sample size, win rate, avg R, max DD R
- Local history table
- **Not** promotion-ready; all strategies remain `researchOnly`

## Phase 4 (complete foundation)
- `/api/calendar` high-impact anchors + warnings schema
- Stale-data flag in Yahoo provider
- `/api/health` system status
- Dashboard: latest signals, calendar, health
- Full nav: Dashboard, Watchlist, Signals, Chart, Strategies, News, Performance, Settings

## Hard limits
- Signal-only — no broker execution
- No fabricated live performance claims
- Confidence is a model score, not probability
- Serverless memory for signals is ephemeral; browser localStorage is durable for the user

## Next optional work
- Wire client minConfidence/minRR into API query params for server-side enforcement
- Durable DB (Vercel KV / Postgres) for multi-device signal history
- Official calendar API provider when credentials available
- Walk-forward promotion gates with minimum sample thresholds
