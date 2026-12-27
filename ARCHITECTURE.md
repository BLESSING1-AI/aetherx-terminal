# Implementation plan

## Phase 1 (done)
- Strategy registry (`lib/strategies/registry.js`)
- Regime classifier (`lib/regime.js`)
- Symbol / class profiles (`lib/symbol-profiles.js`)
- Signal orchestrator (`lib/signal-engine.js`)
- Expanded universe + stocks
- Chart-analysis uses engine
- Strategies API

## Phase 2
- Persistent signal store (active / history / invalidated)
- Watchlist per-symbol settings (enabled strategies, min conf, min RR)
- Signals tab filters + detail drawer

## Phase 3
- Backtester on closed candles only
- Performance by symbol / strategy / regime
- Research vs promoted gates

## Phase 4
- Economic calendar integration
- Stale-data + spread filters
- Dashboard system health

## Non-negotiables
- Signal-only
- No broker gateways
- No fabricated prices or win rates
- Confidence ≠ probability
