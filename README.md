# CurveSniper

> Security Middleware for the AI Agent Era — Autonomous Four.meme graduation sniper on BNB Chain.
> Built on Guardian Protocol's fail-closed architecture.

[![Built for BNB Chain Horizon Hackathon — AI Track](https://img.shields.io/badge/BNB_Horizon-AI_Track-FF6B35?style=for-the-badge)](https://dorahacks.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge)](https://www.typescriptlang.org/)
[![viem](https://img.shields.io/badge/viem-latest-orange?style=for-the-badge)](https://viem.sh)
[![Tests](https://img.shields.io/badge/Tests-195_passed-brightgreen?style=for-the-badge)](#testing)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

---

## What It Does

Four.meme launches hundreds of bonding-curve meme tokens on BNB Chain every day. 95% will never graduate to PancakeSwap. The best entry price is the **graduation moment itself** — when a token's raised funds hit its `maxFunds` target and liquidity migrates to the AMM. Miss that window and you're buying at a worse price. Watch 500 curves at once? No human can.

**CurveSniper can.** It is an autonomous agent that:

1. **Watches** every new Four.meme launch via direct BSC RPC (no third-party indexer).
2. **Scores** each launch once with GPT-4o through DGrid — evaluating both on-chain metrics *and* the "meme vibe" of the token's name/symbol for brand-new launches where metrics are still zero.
3. **Waits** for the bonding curve to hit its per-token graduation target (dynamic `maxFunds`, not a fixed threshold).
4. **Gates** every buy through Guardian Protocol's 4-analyzer fail-closed safety pipeline.
5. **Executes** on PancakeSwap V3 and manages positions with TP/SL bounds.

The AI is in the **prediction** path, never the **execution** path. Every trade passes through four independent kill switches before any BNB leaves the wallet.

---

## Architecture

```
TokenManager2 events (BSC)  →  FourMemeMonitor (viem, direct RPC)
│                                    ↕ Helper3 reconciliation (15s)
│
├─ on TokenCreate → DGrid (GPT-4o) scores 0–100, cached one-shot
│                   ├─ metrics present: score on velocity, buyers, concentration
│                   └─ metrics zero:   "vibe check" on name/symbol meme-potential
│
├─ on graduation (funds ≥ maxFunds OR LiquidityAdded event)
│      │
│      └─ IF score ≥ 75
│             └─ Guardian Protocol (4 analyzers, fail-closed)
│                    └─ IF safe AND autonomous=on
│                           └─ PancakeSwap V3 swap → register position
│
└─ per-position TP/SL loop (slot0 every 30s)
```

---

## Safety Model — Four Independent Kill Switches

No single failure can lead to an unintended trade. Each gate is independently evaluated:

| # | Kill Switch | Default | What It Does |
|---|---|---|---|
| 1 | **Autonomous Toggle** | `OFF` | Must be explicitly enabled from the dashboard. No key? No trades, ever. |
| 2 | **Graduation Threshold** | `≥ 75` | DGrid's LLM must return a score ≥ 75/100. If the API key is missing or the call fails, the score falls back to **0** — fail-closed. |
| 3 | **Guardian Verdict** | `BLOCK` | All 4 analyzers (GoPlus Token Risk, TX Simulation with 8-variant fuzzer, MEV Detection, AMM Pool Health) must pass. Any timeout, RPC error, or missing data → instant `BLOCK`. |
| 4 | **Liquidity Check** | `BLOCK` | A PancakeSwap V3 pool with non-zero liquidity must exist across tried fee tiers. No pool → no trade. |

**Fail-closed integrity:** With no API keys configured, the system observes and logs every would-be trade but never transacts. The scorer returns 0, Guardian returns BLOCK, and autonomous mode stays off.

---

## Components

| Directory | Purpose |
|---|---|
| `src/fourmeme/` | Event-driven Four.meme monitor — watches `TokenManager2` (creates, buys, sells, graduation) and reconciles via `TokenManagerHelper3`. Handles dynamic per-token `maxFunds` graduation targets. |
| `src/dgrid/` | OpenAI-compatible graduation scorer with "vibe check" for zero-metric launches. One-shot, cached, 5s hard timeout, fail-closed to score 0. |
| `src/execution/` | PancakeSwap V3 smart router executor with position tracking, TP/SL state machine. |
| `src/orchestrator/` | Typed event bus wiring monitor → scorer → guardian → agent. SSE broadcast to dashboard. |
| `src/server/` | Express API routes, SSE broadcaster, health endpoint. |
| `src/analyzers/` | Guardian Protocol 4-analyzer pipeline (ported from HashKey Chain). |
| `frontend/` | Next.js 14 + Tailwind dashboard — Live Curves, Decision Log, Positions, Controls panels. |

---

## Live Performance

- **Launch ingestion rate:** ~2.5 new tokens per minute on BNB Chain mainnet.
- **Event latency:** Sub-15 seconds from on-chain event to dashboard update.
- **Dynamic graduation:** Correctly handles varying targets (e.g., 18 BNB vs. 50 BNB) by reading `maxFunds` directly from the `TokenManagerHelper3` contract.
- **AI Vibe Check:** For brand-new launches where all metrics are zero, the scorer evaluates the "meme potential" of the token's Name and Symbol rather than returning a default 0.

---

## Getting Started

### Prerequisites
- Node.js 20+
- A BSC RPC URL (free tier from drpc.org or Binance dataseeds works)
- (Optional) DGrid API key — without it, scorer falls back to score 0 and observe-only mode is recommended.
- (Optional) Executor private key — required only for real trading. `AUTONOMOUS_MODE=false` by default.

### Backend
```bash
git clone <repo>
cd <repo>
cp .env.example .env        # fill BSC_RPC_URL at minimum
npm install
npm test                     # 195 passing, 0 failing
npm run start:curvesniper    # backend on :3001
```

### Frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                  # dashboard on http://localhost:3000
```

Default state: `AUTONOMOUS_MODE=false`. The agent observes and logs every intended buy without transacting until you flip the switch from the dashboard.

---

## Testing

```bash
npm test                     # 195 backend tests (22 suites)
cd frontend && npm test      # 26 frontend tests (2 suites)
```

Total: **221 tests, 0 failures.**

The integration test (`src/__tests__/integration.test.ts`) boots the full orchestrator with mocked monitor/scorer/guardian/agent and asserts all four gate-paths:
- ✅ Happy path (score ≥ threshold + guardian safe + autonomous on → BUY)
- ✅ Low score → SKIPPED
- ✅ Guardian unsafe → BLOCKED
- ✅ Autonomous off → BLOCKED

---

## Verified On-Chain Addresses (BSC Mainnet, Chain 56)

| Contract | Address |
|---|---|
| Four.meme TokenManager2 | `0x5c952063c7fc8610FFDB798152D69F0B9550762b` |
| Four.meme TokenManagerHelper3 | `0xF251F83e40a78868FcfA3FA4599Dad6494E46034` |
| PancakeSwap V3 SmartRouter | `0x13f4EA83D0bd40E75C8222255bc855a974568Dd4` |
| PancakeSwap V3 Factory | `0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865` |
| WBNB | `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c` |

---

## Configuration

| Variable | Required | Default | Description |
|---|---|---|---|
| `BSC_RPC_URL` | Yes | — | Primary BNB Chain RPC endpoint. |
| `BSC_RPC_URL_2`, `BSC_RPC_URL_3` | No | — | Fallback RPC endpoints. |
| `GOPLUS_API_KEY` | No | — | GoPlus token-risk analyzer key (free tier). |
| `DGRID_API_KEY` | No | — | DGrid/OpenRouter AI gateway key. Scorer stubs to 0 without it. |
| `DGRID_MODEL` | No | `openai/gpt-4o` | LLM model for graduation scoring. |
| `DGRID_TIMEOUT_MS` | No | `5000` | Hard timeout for scorer calls. |
| `EXECUTOR_PRIVATE_KEY` | Trading only | — | 0x-prefixed 32-byte hex. Agent stubs without it. |
| `AUTONOMOUS_MODE` | No | `false` | Enable live trading. |
| `BUY_AMOUNT_BNB` | No | `0.01` | Base trade size. |
| `GRADUATION_THRESHOLD` | No | `75` | Minimum AI score to trigger Guardian gate. |
| `SLIPPAGE_BPS` | No | `1500` | Execution slippage tolerance. |
| `DEADLINE_SECONDS` | No | `180` | Transaction deadline. |
| `POLL_INTERVAL_MS` | No | `30000` | TP/SL price polling interval. |
| `MAX_OPEN_POSITIONS` | No | `5` | Hard position cap. |
| `TAKE_PROFIT_MULTIPLE` | No | `2.0` | TP exit multiplier. |
| `STOP_LOSS_FRACTION` | No | `0.3` | SL exit fraction. |
| `FOUR_MEME_POLL_INTERVAL_MS` | No | `15000` | Helper3 reconciliation interval. |
| `FOUR_MEME_MAX_TRACKED_TOKENS` | No | `500` | Memory cap on tracked tokens. |
| `PORT` | No | `3001` | Backend API port. |

---

## Limitations (Honest Section)

- **Single machine, in-memory state.** A crash loses open-position tracking until the TP/SL loop picks back up on restart (positions are still on-chain).
- **No retries on buy or sell.** A single RPC blip can miss an entry.
- **DGrid score is one-shot.** If momentum changes drastically post-launch, the score doesn't update.
- **TP/SL are fixed multiples,** not regime-aware.

---

## What We'd Build Next

- On-chain Guardian verdict logging (contract already deployed on HashKey; BSC port is a half-day).
- Secondary LLM for post-graduation exit timing, replacing fixed TP/SL.
- Paper-trading mode with a ledger for backtesting scorer accuracy.
- Multi-chain expansion to Base, Solana pump.fun.

---

## License

MIT

## Acknowledgments

Guardian Protocol is the base layer. GoPlus provides token-risk data. DGrid provides OpenAI-compatible inference. PancakeSwap V3 is the execution venue. Four.meme is the target market.
