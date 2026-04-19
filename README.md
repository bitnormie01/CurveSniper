# Guardian Protocol

[![Built for BNB Chain Horizon Hackathon — AI Track](https://img.shields.io/badge/BNB_Horizon-AI_Track-FF6B35?style=for-the-badge)](https://dorahacks.io)
[![BNB Chain](https://img.shields.io/badge/BNB_Chain-177_Mainnet-0EA5E9?style=for-the-badge)](https://bscscan.com)
[![BNB Testnet](https://img.shields.io/badge/BNB_Testnet-133-14B8A6?style=for-the-badge)](https://testnet-bscscan.com)
[![Tests](https://img.shields.io/badge/Tests-83%2F83_Passing-22C55E?style=for-the-badge)](#test-status)

> **Fail-closed AI security reasoning layer that blocks dangerous trades before autonomous agents execute them on BNB Chain.**

Guardian Protocol is a pre-execution security middleware for autonomous AI agents on BNB Chain. It evaluates every swap before execution and returns a single machine-readable verdict backed by four analyzers running in parallel:

| Analyzer | What It Does |
|---|---|
| **Token Risk** | Dual-oracle GoPlus assessment — honeypot, tax, blacklist, mint, ownership |
| **TX Simulation** | eth_call with dual-RPC cross-validation — revert detection, slippage |
| **MEV Detection** | Dynamic slippage capping based on trade size and volatility heuristics |
| **AMM Pool Health** | Concentrated liquidity tick scanning — thin liquidity, tick gaps, price deviation |

**The fail-closed model is the differentiator.** If any analyzer cannot complete — API timeout, RPC failure, unknown contract — the verdict is **BLOCK**. Guardian does not warn. It blocks.

Built for **BNB Chain Horizon Hackathon — AI Track**.

---

## Why This Exists

Autonomous AI agents are starting to execute on-chain transactions without human review. A trading bot that can swap tokens in milliseconds will not pause to read a warning banner. Existing security tools are built for humans: they surface risk indicators and expect someone to make a judgment call. Agents don't make judgment calls. They execute. Guardian Protocol closes that gap by returning a structured verdict before the trade executes. Four analyzers run in parallel — token risk, transaction simulation, MEV exposure, AMM pool health — and produce a weighted score. If the score is below threshold, or any analyzer cannot complete, the verdict is BLOCK. No "proceed at your own risk" path. This fail-closed design fits BNB Chain specifically because it is a compliance-native network where auditability and fail-safe behavior are requirements, not nice-to-haves.

## Live Fire Evidence

```
╔═══════════════════════════════════════════════════════════════════════╗
║   🛡️  GUARDIAN PROTOCOL — LIVE FIRE TEST                              ║
║   Target:  BNB Smart Chain (Chain ID 177)                       ║
║   Engine:  4-Analyzer Parallel Architecture                           ║
║   Mode:    Fail-Closed Security Middleware                            ║
║   BNB Hackathon Submission                                        ║
╚═══════════════════════════════════════════════════════════════════════╝

🟢 Small trade    WBNB → USDT (0.01 WBNB)        → APPROVED (score 72, 4 flags)
🔴 Large trade    WBNB → USDT (10,000 WBNB)      → BLOCKED  (score 36, 4 flags)
🔴 Unknown token  0x000...dEaD                    → BLOCKED  (score 0, fail-closed)
🔴 RPC failure    All endpoints unreachable       → BLOCKED  (score 14, fail-closed)
🔴 Oracle failure GoPlus API unreachable          → BLOCKED  (score 14, fail-closed)
```

Raw CLI captures and on-chain proof details for each scenario are in [`demo-evidence/`](./demo-evidence/).

---

## Live Deployment

### BNB Smart Chain (56)

| Contract | Address |
|---|---|
| V3 Factory | [`0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865`](https://bscscan.com/address/0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865) |
| Swap Router | [`0x1b81D678ffb9C0263b24A97847620C99d213eB14`](https://bscscan.com/address/0x1b81D678ffb9C0263b24A97847620C99d213eB14) |
| WBNB/USDT Pool | [`0xEB33d6666dd2359cB1BF6Ea6D72286Cc1b4a778A`](https://bscscan.com/address/0xEB33d6666dd2359cB1BF6Ea6D72286Cc1b4a778A) |
| WBNB Token | `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c` |
| USDT Token | `0x55d398326f99059fF775485246999027B3197955` |

### BNB Smart Chain Testnet (133)

| Contract | Address |
|---|---|
| **GuardianProofLogger** | [`0x7384cbB4dC7dE54d49DdA4E44731003413D17D7F`](https://testnet-bscscan.com/address/0x7384cbB4dC7dE54d49DdA4E44731003413D17D7F) |
| Deployer Wallet | [`0x2B6E71C59f571969Ae9C32373aa4Ce48054cbF27`](https://testnet-bscscan.com/address/0x2B6E71C59f571969Ae9C32373aa4Ce48054cbF27) |
| Deploy TX | `0xb078d8c9e7600388c8177e3618a118749b112ffda1cdc22ea2d3899001847f18` |

**On-chain proof transactions:**
- Phase 4 BLOCK verdict (fresh): [`0x16eaf37129bb35a1dc90e62a8f05e03c490f2f44b789df719327d791a03cb26a`](https://testnet-bscscan.com/tx/0x16eaf37129bb35a1dc90e62a8f05e03c490f2f44b789df719327d791a03cb26a)
- Blocked verdict: [`0x75a2f3911b9cde279d603497b1c1d3c6a35aee4a6da668fccd7f5a77fdac8799`](https://testnet-bscscan.com/tx/0x75a2f3911b9cde279d603497b1c1d3c6a35aee4a6da668fccd7f5a77fdac8799)
- Approved verdict: [`0x2b136c8e111909ce3ed1f0efacaf58e7569c7a871e9de178883b3d844d31b225`](https://testnet-bscscan.com/tx/0x2b136c8e111909ce3ed1f0efacaf58e7569c7a871e9de178883b3d844d31b225)

---

## Quick Start

**Requirements:**
- Node.js ≥ 20.0.0

```bash
npm install
cp .env.example .env
npm test          # 83/83 tests
npm run live-fire # End-to-end evaluation against BNB Smart Chain Testnet (chain 133)
```

## CLI Usage

```bash
# Full swap evaluation — 4 analyzers in parallel
npx tsx src/cli.ts evaluate \
  0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c \
  0x55d398326f99059fF775485246999027B3197955 \
  10000000000000000 \
  --chain 177 \
  --user 0xYourWalletAddress  # optional — defaults to 0x0...001; enables wallet-risk analysis when provided

# Token-only risk scan
npx tsx src/cli.ts scan-token \
  0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c \
  --chain 177

# Transaction pre-flight simulation
npx tsx src/cli.ts simulate-tx \
  0x095ea7b30000000000000000000000006b3... \
  --user 0xYourWalletAddress \
  --chain 177
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `BSC_RPC_URL` | Yes | Primary BNB Chain RPC (`https://bsc-dataseed.binance.org`) |
| `BSC_RPC_URL_2` | No | Secondary RPC for cross-validation (`https://bsc.drpc.org`) |
| `BSC_RPC_URL_3` | No | Tertiary RPC failover (`https://bsc-dataseed1.binance.org`) |
| `GOPLUS_API_KEY` | No | Optional GoPlus API key for higher rate limits |
| `DEPLOYER_KEY` | Deploy only | Private key for testnet contract deployment |
| `GUARDIAN_SAFETY_THRESHOLD` | No | Minimum score to approve (default: 70) |
| `GUARDIAN_MAX_SLIPPAGE_BPS` | No | Max acceptable slippage in basis points (default: 500) |
| `GUARDIAN_TX_SIMULATION_TIMEOUT_MS` | No | Simulation timeout in ms (default: 10000) |
| `GUARDIAN_RPC_ENDPOINT_TIMEOUT_MS`  | No | Per-endpoint timeout in ms (default: 5000; enforced floor of 5000ms) |

## Architecture

```
Agent Intent → Guardian Protocol → Verdict (execute/block)
                    │
                    ├── Token Risk Analyzer (GoPlus dual-oracle)
                    ├── TX Simulation Analyzer (dual-RPC eth_call)
                    ├── MEV Detection Analyzer (dynamic slippage cap)
                    └── AMM Pool Analyzer (V3 tick scanning)
                    │
                    └── Weighted Scoring Engine → JSON Verdict
                         │
                         └── GuardianProofLogger (on-chain audit trail)
```

## Risk Flag Codes

Guardian defines **30 discrete risk flag codes** across 5 categories:

| Category | Flags |
|---|---|
| Token Risk | `HONEYPOT_DETECTED`, `MINT_FUNCTION_PRESENT`, `HIGH_TAX_TOKEN`, `BLACKLIST_FUNCTION`, `OWNERSHIP_NOT_RENOUNCED`, `PROXY_CONTRACT_UPGRADEABLE`, `UNVERIFIED_CONTRACT`, `LOW_HOLDER_COUNT`, `API_UNAVAILABLE`, `TOKEN_NOT_FOUND`, `ANALYZER_ERROR`, `ROUTE_UNAVAILABLE` |
| Liquidity | `LOW_LIQUIDITY_DEPTH`, `SINGLE_POOL_DEPENDENCY`, `LIQUIDITY_LOCKED_EXPIRED`, `HIGH_PRICE_IMPACT` |
| TX/MEV | `TX_SIMULATION_REVERTED`, `SANDWICH_ATTACK_LIKELY`, `FRONTRUN_RISK_HIGH`, `UNEXPECTED_STATE_CHANGE`, `GAS_ESTIMATION_FAILED`, `FUZZING_INVARIANT_VIOLATION` |
| AMM Pool | `AMM_THIN_LIQUIDITY`, `AMM_TICK_GAP_MANIPULATION`, `AMM_PRICE_DEVIATION`, `AMM_ONESIDED_LIQUIDITY`, `AMM_READ_FAILED` |
| Wallet/MEV | `PRIVATE_MEV_FLOW_HIGH`, `EXCESSIVE_TOKEN_APPROVALS`, `APPROVAL_TO_KNOWN_PHISHER`, `WALLET_RECENTLY_DRAINED` |

Each flag includes a severity tier (`critical`/`high`/`medium`/`low`/`info`) and a natural language explanation for AI agent reasoning.

## Proof Logger

Deploy the GuardianProofLogger to BNB Smart Chain Testnet:

```bash
npx tsx scripts/deploy-proof-contract.ts
```

Log a verdict on-chain:

```bash
npx tsx scripts/log-proof.ts \
  --contract 0x7384cbB4dC7dE54d49DdA4E44731003413D17D7F \
  --evaluation-id eval-001 \
  --score 92 \
  --safe true \
  --chain 133
```

The contract stores `evaluationId`, `verdict`, `score`, and `timestamp` immutably. Exposes owner-only `logEvaluation(bytes32,bool,uint256)` and public `getEvaluation(bytes32)`.

## Test Status

```
 ✓ tests/unit/analyzers/amm-pool-analyzer.test.ts    (13 tests)
 ✓ tests/unit/analyzers/mev-detection.test.ts        (12 tests)
 ✓ tests/unit/analyzers/token-risk.test.ts           (9 tests)
 ✓ tests/unit/analyzers/tx-simulation.test.ts        (20 tests)
 ✓ tests/unit/scoring/risk-engine.test.ts            (27 tests)
 ✓ tests/unit/services/trade-context.test.ts         (2 tests)

 Test Files  6 passed (6)
      Tests  83 passed (83)
```

## License

MIT

## DGrid Graduation Scorer (CurveSniper component)

The `DGridScorer` wraps the DGrid AI Gateway (OpenAI-compatible) and produces
a one-shot graduation probability score per token launch. Scores are cached
in memory — each token is scored exactly once.

- Fail-closed: on API error, timeout, or malformed response → `graduationScore: 0`, `source: 'fallback'`.
- Never called in the trading hot path.
- 5-second timeout per call, no retries.

See `src/dgrid/` for the implementation.

## Execution Agent (CurveSniper component)

The `ExecutionAgent` spends BNB. It enforces three gates before any swap:

1. `AUTONOMOUS_MODE=true` (hard kill switch)
2. `graduationScore >= GRADUATION_THRESHOLD` (DGrid)
3. Guardian verdict `isSafeToExecute === true`

Buys via PancakeSwap V3 SmartRouter (WBNB → meme token). Registers a
`Position` with TP=2× entry and SL=−30% entry. Polls pool `slot0` every
30s; sells on TP or SL.

`EXECUTOR_PRIVATE_KEY` is read once at startup and never logged.

See `src/execution/` for the implementation.

## Orchestrator + SSE API (CurveSniper component)

The orchestrator wires the monitor, scorer, Guardian, and execution agent
together. It exposes an Express API with Server-Sent Events for the
dashboard.

**Endpoints:**
- `GET  /api/health`     — service status + stats
- `GET  /api/curves`     — tracked bonding curves + metrics
- `GET  /api/positions`  — open and closed positions
- `GET  /api/decisions`  — recent decision-log entries
- `POST /api/config`     — update `autonomousMode`, `buyAmountBnb`, `graduationThreshold` at runtime
- `GET  /api/stream`     — SSE stream of all live events

Start with:
```bash
npm run start:curvesniper
```

Runs on `PORT` (default 3001). `AUTONOMOUS_MODE=false` by default — the agent
logs every intended buy to the decision log but never transacts until you
flip the switch via `POST /api/config`.

## Frontend

The dashboard lives in `frontend/`. See `frontend/README.md` for setup.
