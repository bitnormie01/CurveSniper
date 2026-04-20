# CurveSniper — DoraHacks Submission

**Four.meme AI Sprint · BNB Chain · Built on Guardian Protocol**

---

## TL;DR

CurveSniper is an autonomous agent that watches every new Four.meme bonding-curve launch on BNB Chain, predicts which ones will graduate using an LLM, runs a fail-closed safety check, and buys at graduation — all without any human in the loop.

**The AI is in the prediction path, never the execution path.** Every buy goes through Guardian Protocol's 4-analyzer safety gate before any BNB leaves the wallet.

---

## The Problem

Four.meme's bonding-curve design means the best entry price is at **graduation** — the moment a token's raised funds hit its `maxFunds` target and liquidity migrates to PancakeSwap. Miss the graduation window and you're buying from the post-migration AMM at a worse price.

But catching every graduation means watching hundreds of curves simultaneously and filtering out the 95% of launches that will never graduate: stagnant fills, whale dumps, honeypots, rug creators.

**Humans can't watch 500 curves at once.** An LLM scoring each launch once, plus a deterministic safety gate before every trade, can.

---

## How It Works

```
TokenManager2 events (BSC)  →  FourMemeMonitor (viem, direct RPC)
│                                    ↕ Helper3 reconciliation (15s)
│
├─ on TokenCreate → DGrid (GPT-4o) scores 0–100, cached one-shot
│                   ├─ metrics present → score on velocity, buyers, concentration
│                   └─ metrics zero   → "vibe check" on name/symbol meme-potential
│
├─ on graduation (funds ≥ maxFunds OR LiquidityAdded)
│      │
│      └─ IF score ≥ 75
│             └─ Guardian Protocol (4 analyzers, fail-closed)
│                    └─ IF safe AND autonomous=on
│                           └─ PancakeSwap V3 swap → register position
│
└─ per-position TP/SL loop (slot0 every 30s)
```

### Four Independent Kill Switches

1. **Autonomous mode** — off by default. Must be explicitly toggled from the dashboard. No private key? Agent stubs entirely.
2. **Graduation score** — DGrid's LLM must return ≥ 75/100. If the API key is missing or the call errors out, the system falls back to a **score of 0** — fail-closed, no risky trades ever.
3. **Guardian verdict** — all 4 analyzers must pass (GoPlus Token Risk, TX Simulation with 8-variant invariant fuzzer, MEV Detection, AMM Pool Health). Any failure — timeout, RPC error, missing data — produces an instant `BLOCK`.
4. **Pool discovery** — a PancakeSwap V3 pool with non-zero liquidity must exist across tried fee tiers before any transaction is initiated.

---

## Key Technical Innovations

### Dynamic Graduation Targets
Unlike systems that assume a fixed 18 BNB threshold, CurveSniper reads `maxFunds` directly from Four.meme's `TokenManagerHelper3` contract for each token. The agent correctly handles varying graduation targets (e.g., 18 BNB vs. 24 BNB vs. 50 BNB) and detects graduation via either `funds ≥ maxFunds` or the `LiquidityAdded` event.

### AI "Vibe Check" for New Launches
The AI doesn't just look at numbers. For brand-new launches where all on-chain metrics (bnbRaised, fillVelocity, uniqueBuyers) are still zero, the scorer evaluates the **"meme potential"** of the token's Name and Symbol — catchy trending names score high, random gibberish scores low. This produces non-zero, actionable scores from the very first block.

### Fail-Closed Integrity
The system is secure by default. With no API keys configured: scorer returns 0, Guardian returns BLOCK, autonomous mode stays off. No configuration error, missing credential, or network timeout can ever produce an unintended trade.

### Score Granularity
The LLM uses the full 0-100 scale without rounding to multiples of 5 or 10, producing differentiated scores that reflect subtle differences in meme-vibe, name appeal, and on-chain signals.

---

## The Guardian Base

Guardian Protocol (originally built for OKX Build X on HashKey Chain, now ported to BNB Chain) is a **fail-closed security middleware**. All 4 analyzers run in parallel; any failure produces a BLOCK verdict. It is never "probably safe." The same architecture that refuses to let a user sign a bad transaction now refuses to let the agent execute a bad buy.

---

## What's in the Repo

| Directory | Purpose |
|---|---|
| `src/fourmeme/` | viem-native Four.meme monitor — event-driven (`TokenCreate`, `TokenPurchase`, `TokenSale`, `LiquidityAdded`) with Helper3 reconciliation. No third-party indexer. |
| `src/dgrid/` | DGrid AI Gateway scorer — OpenAI SDK, 5s hard timeout, fail-closed to score 0. Includes "vibe check" prompt for zero-metric launches. |
| `src/execution/` | PancakeSwap V3 execution agent with TP/SL state machine. |
| `src/orchestrator/` | Typed SSE event bus wiring all components. |
| `src/server/` | Express routes and SSE broadcaster. |
| `src/analyzers/` | Guardian Protocol 4-analyzer pipeline. |
| `frontend/` | Next.js 14 + Tailwind dashboard — 4 live panels. |

---

## Verified Endpoints (BSC Mainnet, Chain 56)

- **PancakeSwap V3 SmartRouter:** `0x13f4EA83D0bd40E75C8222255bc855a974568Dd4`
- **PancakeSwap V3 Factory:** `0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865`
- **WBNB:** `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c`
- **Four.meme TokenManager2:** `0x5c952063c7fc8610FFDB798152D69F0B9550762b`
- **Four.meme TokenManagerHelper3:** `0xF251F83e40a78868FcfA3FA4599Dad6494E46034`

---

## Live Performance

| Metric | Value |
|---|---|
| Launch ingestion rate | ~2.5 tokens/min on BSC mainnet |
| Event-to-dashboard latency | < 15 seconds |
| Test suite | 195 backend + 26 frontend = **221 tests, 0 failures** |
| Uptime (live test session) | 6+ minutes, zero errors, 10 tokens tracked and scored |

---

## Test Discipline

`npm test` — **195 tests passed, 0 failures.** Every phase was committed only after the test suite was green. The integration test boots the full orchestrator with mocked monitor/scorer/guardian/agent and asserts the four gate-paths: happy, low-score, unsafe, autonomous-off.

---

## Quickstart

```bash
git clone <repo>
cd <repo>
cp .env.example .env        # fill BSC_RPC_URL; DGRID_API_KEY and EXECUTOR_PRIVATE_KEY optional
npm install
npm run start:curvesniper   # backend on :3001

# in another terminal:
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                 # dashboard on :3000
```

Default state: `AUTONOMOUS_MODE=false`. The agent observes and logs every intended buy without transacting until you flip the switch from the dashboard.

---

## What We'd Build Next

- On-chain log of every Guardian verdict (the `GuardianProofLogger` contract is already deployed for the HashKey variant; BSC port is a half-day).
- Secondary LLM for post-graduation exit timing, replacing the fixed 2x TP / -30% SL.
- Paper-trading mode for backtesting the scorer against actual graduation outcomes.
- Multi-chain expansion to Base and Solana pump.fun.

---

## Links

- Demo video: `<link>`
- DoraHacks: `<link>`
- Repo: `<link>`
