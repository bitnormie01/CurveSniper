# CurveSniper — DoraHacks Submission

**Four.meme AI Sprint · BNB Chain · Built on Guardian Protocol**

---

## TL;DR

CurveSniper is an autonomous trading agent that monitors every Four.meme bonding-curve launch on BNB Chain, predicts graduation probability using an AI-driven vibe and momentum scorer, and executes optimal entries. It operates behind a deterministic, fail-closed safety gate ensuring that the AI never has raw wallet access. The system is battle-tested, monitoring ~2.5 to 3 launches per minute with sub-15s latency, and backed by a pristine test suite.

---

## The Thesis: AI in the Prediction Path, Never the Execution Path

The core philosophy of CurveSniper is that AI should provide intelligence, not raw control. Giving an LLM raw wallet access and transaction-signing authority is a catastrophic security risk in DeFi. 

Instead, CurveSniper places the AI purely in the **prediction path**. It analyzes, scores, and recommends. But before a single fraction of BNB is spent, the trade must pass through the **Guardian** — a rigid, deterministic safety gate. If Guardian's four analyzers (Token Risk, MEV, TX Simulation, and AMM Health) do not return an absolute pass, the transaction is blocked. The result is secure, AI-driven middleware that brings institutional-grade fail-closed safety to the volatile world of meme token sniping.

---

## Live Performance & Metrics

We didn't just build a bot; we built robust, scalable infrastructure.

- **Bulletproof Test Suite**: 195 unit and integration tests are passing with 0 failures, validating every fail-closed edge case.
- **Dynamic Graduation Targets**: Unlike hardcoded systems, the monitor successfully tracks custom graduation targets (e.g., 50 BNB vs standard 18 BNB) by dynamically reading `maxFunds` via `TokenManagerHelper3`.
- **High Throughput**: Successfully monitoring ~2.5 to 3 launches per minute with sub-15s latency from chain to dashboard.
- **AI Alpha Generation**: The DGrid AI correctly applies "Vibe Checks" on 0-metric tokens, identifying alpha (like "HODL" scoring 85) while filtering out low-effort or gibberish tokens (scoring 0-42).

---

## Links

- **Demo Video**: [Insert Video Link Here]
- **Repository**: [Insert Repo Link Here]
