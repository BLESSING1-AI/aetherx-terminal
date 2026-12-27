# AETHER X Terminal

Multi-asset **signal-only** intelligence platform (research / paper signals).

**Repo:** https://github.com/BLESSING1-AI/aetherx-terminal  
**Branch:** `main`

## What’s live (Phases 1–4)

| Phase | Delivered |
|-------|-----------|
| 1 | Strategy registry (SMC, Trend, MR, Session, Volatility, CRT), regime classifier, symbol profiles |
| 2 | Signals filters, detail drawer, per-symbol settings, local history, `/api/signals` |
| 3 | Research backtest `/api/backtest`, Performance panel |
| 4 | Calendar `/api/calendar`, health `/api/health`, Dashboard, full nav, stale-data rejection |

## UI navigation

- **Home** — overview, latest signals, calendar, health  
- **Watch** — search / add / remove, per-symbol settings  
- **Signals** — scan watchlist, filters, detail drawer  
- **Chart** — Lightweight Charts + analyze  
- **More** — Strategies, News, Performance (backtest), Risk & Settings  

## APIs

- `GET /api/price?symbol=XAUUSD,BTCUSD`
- `GET /api/chart-analysis?symbol=XAUUSD&tf=H1`
- `GET /api/strategies`
- `GET|POST /api/signals`
- `GET /api/backtest?symbol=XAUUSD&strategy=trend`
- `GET /api/calendar`
- `GET /api/health`

## Defaults

- Min confidence **75** · Min RR **1.8** · Expiry **12h**  
- All strategies **`researchOnly`**  
- **No** broker execution  

## Deploy

Vercel → Import this repo → Production branch **`main`** → Redeploy.  
Hard-refresh the site after deploy.

## Honest limits

- Backtest stats are **illustrative**, not a live track record  
- Calendar times are **reference anchors** — confirm officially  
- Serverless signal memory is ephemeral; browser storage holds your history  
