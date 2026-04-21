# Comprehensive Technical Audit — CurveSniper (BSC)

**Role:** Senior Smart Contract Security Researcher and Lead Systems Architect
**Scope:** `src/fourmeme/`, `src/dgrid/`, `src/execution/`, `src/orchestrator/`, `src/server/`, `frontend/`, `src/main.ts`

## Executive Summary
The CurveSniper architecture demonstrates a strong defense-in-depth approach, isolating the LLM entirely to the prediction path while enforcing strict structural bounds (Guardian Protocol and execution limits) in the hot path. The fail-closed integrity is mathematically sound; missing configurations or unavailable APIs correctly produce `BLOCK` verdicts without causing regressions.

However, during deep-dive analysis, a few critical logic flaws surrounding the execution of delayed swaps (TP/SL) and event-based token discovery were found which could lead to failed sells or missed graduations.

---

## 🛑 Critical Findings
*(Bugs that will crash the app or lose funds)*

*No critical findings that lead to private key leakage, unbounded fund draining, or un-permissioned execution were discovered.* `EXECUTOR_PRIVATE_KEY` handles are correctly sandboxed in `wallet.ts`, only passed to `viem` execution closures, and never exposed via SSE or logging endpoints.

---

## ⚠️ High/Medium Risks
*(Logic errors or architectural inconsistencies)*

### 1. Slippage Calculation Flaw on Stop-Loss Executions (`src/execution/agent.ts`)
**Severity: High**
In `agent.ts`, when a position is closed via `closePosition` for TP/SL bounds, `amountOutMinBnb` is calculated based on the *constant bound* (`position.stopLossBnb` or `position.takeProfitBnb`) rather than the *actual current price*:
```typescript
const referencePrice = reason === 'closed_tp' ? position.takeProfitBnb : position.stopLossBnb;
const expectedBnb = referencePrice * Number(balance) / 10 ** decimals;
```
If a token experiences a sharp crash, sweeping well past the Stop-Loss boundary (e.g., SL is at 0.7 BNB, but the current poll tick reads 0.5 BNB), the Execution Agent will attempt to sell using a minimum output calculated at `0.7 BNB`. Because the slippage multiplier (15%) reduces the minimum to `0.595 BNB`, but the current pool price is `0.5 BNB`, the transaction will **always revert** when hitting the router. The asset will remain depreciating in the wallet.
**Fix:** The slippage calculation for `closePosition` must use `currentPrice` passed into the method, not the `takeProfitBnb` / `stopLossBnb` static references.

### 2. Flawed Address Ordering Assumption in Liquidity Event (`src/fourmeme/monitor.ts`)
**Severity: Medium-High**
In `handleLiquidityAdded(log)`, the system assumes the meme token is always emitted as `args.token1`:
```typescript
const tokenAddr = args.token1 as Address;
```
In standard AMMs (Uniswap V2/V3), pair tokens are sorted lexicographically (`token0 < token1`). If a meme token address happens to be completely alphanumeric and lexicographically smaller than WBNB (`0xbb4CdB...`), it will be placed in `token0`. Missing this event means tracking will falsely assume the token hasn't graduated until manual polling reconciles it, introducing lag.
**Fix:** Explicitly extract the token by filtering out `WBNB`. E.g., `const token = args.token0 === WBNB ? args.token1 : args.token0;`

### 3. Missing Checksums on Stateful Maps (`frontend/lib/useSse.ts` & Backend State)
**Severity: Medium**
Maps in `useSse.ts` (`curves`, `scores`, `verdicts`, `positions`) and parts of backend Orchestrator set keys directly from `e.launch.tokenAddress` or `log.args.token`.
While viem typically outputs normalized checksum addresses, interactions across different environments, or manually supplied tokens in the future, could lead to case-mismatches. For example, `agent.ts` explicitly lowercases address keys for `pollIntervals` (`tokenAddress.toLowerCase()`), creating an inconsistent state structure.
**Fix:** Normalize all address map inserts and lookups using standard `.toLowerCase()` to guarantee cache hit rates.

---

## ℹ️ Low/Informational
*(Code smell, optimization, or UI polish)*

### 1. Interval Ghost Poll Leak Risk (`src/execution/agent.ts`)
When `startPollLoop()` is called, it directly sets `this.pollIntervals.set(key, intervalId)`. While `Orchestrator` limits multiple buy calls via the graduation lifecycle, if an event causes an agent to "re-buy" or if `startPollLoop` is invoked twice for any reason, the previous `NodeJS.Timeout` reference is lost without `clearInterval()`, leading to a ghost-poll zombie loop pulling RPC data infinitely.
**Fix:** Add `this.clearPollInterval(tokenAddress)` at the very beginning of `startPollLoop`.

### 2. EventSource Arrays Replay Bloat (`frontend/lib/useSse.ts`)
The `useSse` hook handles `case 'decision':` by un-shifting into a capped array. If the SSE drops and the EventSource interface leverages auto-reconnects, and the backend ever adds historical replays upon connection, the array will prepend duplicates of historical events.
**Fix:** Filter by transaction hash or token event ID when adding to the `decisions` array.

### 3. Vibe Check & Anchoring Evaluation (`src/dgrid/prompt.ts`)
Prompt modifications for Vibe Checks and Granularity are excellent ("Do not round scores... 78 is different from 82" and handling `metrics` when 0). The design safely extracts heuristic evaluations for zero-tick tokens as intended. This implementation is confirmed solid.

---

## 🏁 Final Verdict

**Verdict:** The codebase is almost "**Submission Ready**".
The structural integrity, fail-closed mechanism, and AI isolation are extremely well-executed. However, the application must squash the **SL Slippage Revert Loop** and **Lexicographical Token Extraction** flaws before recording the final live demo; otherwise, a volatile graduation tick during the demonstration could result in a failed transaction or unhandled token state. Fix those two high/medium risks, and it is flawless.
