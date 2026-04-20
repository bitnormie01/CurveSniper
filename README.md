# CurveSniper

> Autonomous AI agent for Four.meme bonding curves on BNB Chain.
> Built on top of Guardian Protocol's fail-closed security middleware.

[![Built for BNB Chain Horizon Hackathon — AI Track](https://img.shields.io/badge/BNB_Horizon-AI_Track-FF6B35?style=for-the-badge)](https://dorahacks.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge)](https://www.typescriptlang.org/)
[![viem](https://img.shields.io/badge/viem-latest-orange?style=for-the-badge)](https://viem.sh)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

## What it does

CurveSniper is an autonomous agent that watches every new Four.meme bonding-curve launch on BNB Chain, predicts which ones will graduate using an LLM, runs a fail-closed safety check, and buys at graduation — all without any human in the loop. The AI is in the **prediction** path, never the **execution** path. Every buy goes through Guardian Protocol's 4-analyzer safety gate before any BNB leaves the wallet.

## Architecture

```
Four.meme factory events  →  FourMemeMonitor (viem, direct BSC RPC)
│
├─ on launch → DGrid (GPT-4o) scores 0–100, cached one-shot
│
├─ on graduation (funds >= maxFunds)
│      │
│      └─ IF score ≥ 75
│             └─ Guardian (4 analyzers, fail-closed)
│                    └─ IF safe AND autonomous=on
│                           └─ PancakeSwap V3 swap, register position
│
└─ per-position TP/SL loop (slot0 every 30s)
```

See [SUBMISSION.md](./SUBMISSION.md) for the full pitch and hackathon context.

## Components

- **Guardian Protocol** (`src/analyzers/`): 4-analyzer parallel architecture (Token Risk, TX Simulation, MEV, AMM) that fails-closed to a BLOCK verdict on any error.
- **Four.meme Monitor** (`src/fourmeme/`): viem-native factory and curve watcher; no third-party indexers used.
- **DGrid Scorer** (`src/dgrid/`): OpenAI-compatible graduation predictor caching one-shot scores per token.
- **Execution Agent** (`src/execution/`): PancakeSwap V3 smart router executor with position tracking and TP/SL bounds.
- **Orchestrator + SSE** (`src/orchestrator/`, `src/server/`): Connects components on a typed event bus and broadcasts state via `/api/stream`.
- **Frontend Dashboard** (`frontend/`): Next.js 14 + Tailwind single-page dashboard for observing the autonomous agent.

## Getting started

### Prerequisites
- Node.js 20+
- A BSC RPC URL (free tier from drpc.org or binance dataseeds works)
- (Optional) DGrid API key — without it, scorer falls back to score 0 and observe-only mode is recommended.
- (Optional) An executor private key — required only for real trading. `AUTONOMOUS_MODE=false` by default, so a missing key is fine for demos.

### Backend
```bash
cp .env.example .env
# Edit .env to set BSC_RPC_URL at minimum.
npm install
npm test                      # should show passing, 0 failing
npm run start:curvesniper
```

### Frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm test
npm run dev                   # http://localhost:3000
```

## Testing

`npm test` at the repo root runs Vitest across all backend packages including the `src/__tests__/integration.test.ts` end-to-end test (221 tests).

`cd frontend && npm test` runs the frontend unit tests.

## Configuration

| Variable | Required | Description |
|---|---|---|
| `BSC_RPC_URL`, `BSC_RPC_URL_2`, `BSC_RPC_URL_3` | Yes | Primary and fallback BNB Chain RPCs. |
| `GOPLUS_API_KEY` | No | GoPlus API key for higher rate limits (Token Risk Analyzer). |
| `DGRID_API_KEY`, `DGRID_MODEL`, `DGRID_TIMEOUT_MS` | No | Graduation scorer config. Scorer stubs to 0 if key is omitted. |
| `EXECUTOR_PRIVATE_KEY` | Real trading | Private key for execution. |
| `AUTONOMOUS_MODE` | No | If false, agent logs buys but does not send them. Default `false`. |
| `BUY_AMOUNT_BNB` | No | Base trade size in BNB. Default `0.01`. |
| `GRADUATION_THRESHOLD` | No | Minimum score (0-100) to trigger Guardian gate. Default `75`. |
| `SLIPPAGE_BPS` | No | Default execution slippage basis points. Default `1500`. |
| `DEADLINE_SECONDS` | No | Execution deadline offsets. Default `180`. |
| `POLL_INTERVAL_MS` | No | TP/SL polling interval. Default `30000`. |
| `MAX_OPEN_POSITIONS` | No | Hard position cap. Default `5`. |
| `TAKE_PROFIT_MULTIPLE`, `STOP_LOSS_FRACTION` | No | TP/SL multipliers. Default `2.0`, `0.3`. |
| `FOUR_MEME_POLL_INTERVAL_MS`, `FOUR_MEME_MAX_TRACKED_TOKENS` | No | Monitor settings. Defaults `15000`, `500`. |
| `GUARDIAN_SAFETY_THRESHOLD`, `GUARDIAN_MAX_SLIPPAGE_BPS` | No | Guardian acceptance criteria bounds. Defaults `70`, `1500`. |
| `GUARDIAN_TX_SIMULATION_TIMEOUT_MS`, `GUARDIAN_RPC_ENDPOINT_TIMEOUT_MS` | No | Guardian simulation and generic rpc timeouts. Defaults `10000`, `1500`. |
| `GUARDIAN_LOG_LEVEL` | No | Service trace levels. Default `info`. |
| `PORT` | No | Port for the backend API and SSE points. Default `3001`. |

## Safety model

The agent contains four independent kill switches on the buy path:
1. `AUTONOMOUS_MODE=false` runs by default. You must explicitly request the orchestrator to engage live-fire execution.
2. `GRADUATION_THRESHOLD` defaults to a 75/100 threshold enforced cleanly ahead of execution execution logic.
3. Guardian fail-closed structure requires all four of its internal analyzers to emit success scores and finish successfully. A corrupted simulation or HTTP timeout causes an instant `BLOCK`.
4. The router verifies a pool is actively listed on PancakeSwap V3 across known fee tiers and avoids initiating transactions for dead-ends before transacting. 

## Limitations (honest section)

- Single machine, in-memory state. A crash loses open-position tracking until the TP/SL loop picks back up on restart (positions are still on-chain, just not monitored in memory).
- No retries on buy or sell. A single RPC blip at the moment of execution can miss the entry.
- DGrid score is one-shot per token; if momentum changes drastically post-launch, the score doesn't update.
- TP/SL are fixed multiples, not regime-aware.

## License

MIT

## Acknowledgments

Guardian Protocol is the base layer. GoPlus provides token-risk data. DGrid provides OpenAI-compatible inference. PancakeSwap V3 is the execution venue. Four.meme is the target market.
