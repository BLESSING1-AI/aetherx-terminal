# AETHER X Terminal

Multi-asset **signal-only** intelligence platform (research / paper signals).

## Architecture audit (Phase 1 complete)

| Area | Before | After |
|------|--------|--------|
| Strategy | One universal scorer for all symbols | Modular registry: SMC, Trend, Mean reversion, Session, Volatility, CRT |
| Selection | Same logic everywhere | Regime classifier + asset-class / symbol profiles |
| Universe | FX / metals / crypto / indices / energy | + liquid stocks (AAPL, MSFT, NVDA, TSLA, AMZN) |
| Signals | Basic BUY/SELL/NO_TRADE | Full payload: strategy, regime, RR ladder, expiry, invalidation, research flag |
| Execution | Disabled | Still **disabled** — signal-only |
| Secrets | Server env only | Unchanged — never on frontend |

## Data

- Provider: Yahoo public charts (reference / may be delayed)
- Optional Twelve / Coinbase where configured on host
- No signal if candles missing or unreliable

## Strategy status

All strategies are **`researchOnly: true`**.  
Do **not** treat scores as proof of profitability.  
Promotion requires min sample size, walk-forward / OOS tests, costs (spread, slip).

## Defaults

- Min confidence: **75 / 100** (per profile)
- Min RR: **1.8**
- Signal expiry: **12h** (profile)

## Deploy

Vercel → Import `BLESSING1-AI/aetherx-terminal` → branch `main`.

## Roadmap (next phases)

2. Per-symbol settings persistence + signal history store  
3. Backtest / forward-test harness with costs  
4. News calendar + high-impact filter  
5. Full dashboard nav (Performance, News, Settings)  
6. Provider abstraction + multi-provider failover  
