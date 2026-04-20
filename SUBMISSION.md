# CurveSniper

**Four.meme AI Sprint · BNB Chain · built on Guardian Protocol**

## TL;DR

CurveSniper is an autonomous agent that watches every new Four.meme
bonding-curve launch on BNB Chain, predicts which ones will graduate using
an LLM, runs a fail-closed safety check, and buys at graduation — all
without any human in the loop.

The AI is in the **prediction** path, never the **execution** path. Every
buy goes through Guardian Protocol's 4-analyzer safety gate before any BNB
leaves the wallet.

## Why this matters

Four.meme's bonding-curve design means the best entry price is at
graduation — the moment a token migrates to PancakeSwap. Miss the
graduation window and you're buying from the post-migration AMM at a
worse price. Catch every graduation and you need to filter out the 95%
of launches that will never graduate (stagnant fills, whale dumps,
honeypots, rug creators).

Humans can't watch 500 curves at once. An LLM scoring each launch once,
plus a deterministic safety gate before every trade, can.

## How it works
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

Four independent kill switches on the buy path:

1. **Autonomous mode** — off by default, must be explicitly toggled.
2. **Graduation score** — DGrid's LLM must return ≥ 75.
3. **Guardian verdict** — all 4 analyzers must pass (GoPlus token risk, TX simulation, MEV detection, AMM pool health).
4. **Pool discovery** — a PancakeSwap V3 pool with non-zero liquidity must exist across the tried fee tiers.

## The Guardian base

Guardian Protocol (originally built for OKX Build X, now on BNB Chain) is
a fail-closed security middleware. All 4 analyzers run in parallel; any
failure — timeout, RPC error, missing data — produces a BLOCK verdict. It
is never "probably safe." The same architecture that refuses to let a
user sign a bad transaction now refuses to let the agent execute a bad
buy.

## What's in the repo

- `src/fourmeme/` — viem-native Four.meme factory + curve monitor. No third-party indexer.
- `src/dgrid/` — DGrid AI Gateway scorer, OpenAI SDK, 5s hard timeout, fail-closed to score 0.
- `src/execution/` — PancakeSwap V3 execution agent with TP/SL state machine.
- `src/orchestrator/` — wires all of the above, typed SSE event bus.
- `src/server/` — Express routes and SSE broadcaster.
- `src/analyzers/`, `src/evaluator.ts` — the original Guardian 4-analyzer pipeline.
- `frontend/` — Next.js 14 + Tailwind dashboard, 4 live panels.

## Verified endpoints (mainnet BNB Chain, chain 56)

- PancakeSwap V3 SmartRouter: `0x13f4EA83D0bd40E75C8222255bc855a974568Dd4`
- PancakeSwap V3 Factory:     `0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865`
- WBNB:                       `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c`
- Four.meme TokenManager2:      `0x5c952063c7fc8610FFDB798152D69F0B9550762b`
- Four.meme Helper3:            `0xF251F83e40a78868FcfA3FA4599Dad6494E46034`

## Test discipline

`npm test` — 221 unit + integration tests, 0 failures. Every phase was
committed only after the test suite was green. The integration test boots
the full orchestrator with mocked monitor/scorer/guardian/agent and
asserts the four gate-paths: happy, low-score, unsafe, autonomous-off.

## Quickstart

```bash
git clone <repo>
cd <repo>
cp .env.example .env        # fill BSC_RPC_URL; DGRID_API_KEY and EXECUTOR_PRIVATE_KEY optional for observe-only mode
npm install
npm run start:curvesniper   # backend on :3001

# in another terminal:
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                 # dashboard on :3000
```

Default state: `AUTONOMOUS_MODE=false`. The agent observes and logs
every intended buy without transacting until you flip the switch from
the dashboard.

## What I'd build next with more time

- On-chain log of every Guardian verdict (the `GuardianProofLogger`
  contract is already deployed for the HashKey variant; porting the
  write path to BSC is a half-day.)
- Secondary LLM for post-graduation exit timing, replacing the fixed
  2x TP / -30% SL.
- Paper-trading mode that mirrors live decisions into a ledger without
  spending, for backtesting the scorer against actual graduation
  outcomes.

## Links

- Demo video: <link>
- DoraHacks: <link>
- Repo: <link>
