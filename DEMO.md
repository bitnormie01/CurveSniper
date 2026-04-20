# CurveSniper — 90-Second Demo Script

## Overview

This is the recording plan for the CurveSniper demo video. The demo shows the full autonomous pipeline running live against BNB Chain mainnet, from token discovery to AI scoring to the four-gate safety check.

---

## Shot List

### 1. Title Card (0:00 – 0:08)

**Visual:** Dark background, CurveSniper logo, tagline.

**Text on screen:**
> CurveSniper — Security Middleware for the AI Agent Era
> Autonomous Four.meme graduation sniper on BNB Chain
> Built on Guardian Protocol

---

### 2. Architecture Diagram (0:08 – 0:22)

**Visual:** Static architecture diagram showing the pipeline.

**Voiceover:**
> Four.meme launches hundreds of meme tokens a day on BNB Chain. Most will never graduate to PancakeSwap. The best entry price is the graduation moment itself — but no human can watch five hundred curves at once.
>
> CurveSniper does.

---

### 3. Live Curves Panel (0:22 – 0:38)

**Visual:** Dashboard Live Curves panel populating with real launches. Highlight:
- Token symbols appearing in real-time (~2.5 per minute)
- Score badges (colored by AI score) appearing next to each token
- Dynamic graduation progress bars — show tokens with different `maxFunds` targets (e.g., 18 BNB, 24 BNB, 50 BNB)
- Fill velocity and buyer count updating

**Voiceover:**
> The monitor watches every TokenCreate event on Four.meme's TokenManager2 contract via direct BSC RPC — no indexer, no API dependency. Each token gets a dynamic graduation target read from Helper3. The AI scores each launch once — and for brand-new tokens with no on-chain activity yet, it evaluates the "meme potential" of the name and symbol. Catchy trending names score high. Random gibberish scores low. Sub-15-second latency from on-chain event to dashboard.

---

### 4. Decision Log Panel (0:38 – 0:55)

**Visual:** Zoom into the Decision Log panel. Highlight three entries:
1. **SCORED** — a token with a score of 82, reasoning: "Strong meme name, trending symbol"
2. **SKIPPED_LOW_SCORE** — a token with a score of 23, reasoning: "Gibberish name, no appeal"
3. **BLOCKED_UNSAFE** — a token with a high score but Guardian returned BLOCK (honeypot detected)

**Voiceover:**
> Every decision is logged — scored, skipped, or blocked. The AI only predicts. It never decides. Even a 95-score token gets blocked if Guardian's safety gate detects a honeypot, front-run risk, or thin liquidity. That's fail-closed: four independent kill switches, and ANY single failure blocks the trade.

---

### 5. Controls Panel + Autonomous Toggle (0:55 – 1:15)

**Visual:** Dashboard Controls panel. Show:
- Autonomous mode toggle: OFF → ON
- `config_changed` event appearing in the Decision Log
- Buy amount and graduation threshold sliders

**Voiceover:**
> Observe-only by default. The agent logs every would-be trade and shows you what it would do — without spending a single BNB. You flip the switch when you're ready. And if you remove the API key or the RPC goes down, the system falls back to score zero, verdict BLOCK. No configuration error can produce an unintended trade.

---

### 6. Positions Panel (1:15 – 1:22)

**Visual:** Show the Positions panel (empty in observe-only mode or with a mock position showing TP/SL bounds).

**Voiceover:**
> When autonomous mode is on and a graduation passes all four gates, CurveSniper executes through PancakeSwap V3's smart router and tracks the position with a 2x take-profit and 30% stop-loss, polling slot0 every 30 seconds.

---

### 7. Outro Card (1:22 – 1:30)

**Visual:** Closing card with key stats.

**Text on screen:**
> CurveSniper
> ✓ 221 tests, 0 failures
> ✓ ~2.5 launches/min, sub-15s latency
> ✓ AI in prediction path, never execution path
> ✓ Fail-closed by design — 4 independent kill switches
>
> Four.meme AI Sprint · BNB Chain Horizon Hackathon
> Built on Guardian Protocol

---

## Caption Lines (for silent playback)

| Time | Caption |
|---|---|
| 0:00 | CurveSniper — Security Middleware for the AI Agent Era |
| 0:08 | Monitor every Four.meme launch via BSC RPC + viem |
| 0:15 | GPT-4o scores graduation probability — once per token |
| 0:22 | Live dashboard: tokens streaming in at ~2.5/min |
| 0:30 | Dynamic graduation targets — 18, 24, 50 BNB — read from Helper3 |
| 0:35 | AI "Vibe Check": scoring name/symbol meme-potential for new launches |
| 0:38 | Decision Log: SCORED, SKIPPED, BLOCKED — every action recorded |
| 0:45 | 4 independent kill switches before any BNB leaves the wallet |
| 0:50 | Guardian Protocol: honeypot detection, MEV, simulation, pool health |
| 0:55 | Autonomous mode: off by default — observe everything first |
| 1:05 | Fail-closed integrity: missing keys = score 0, verdict BLOCK |
| 1:15 | PancakeSwap V3 execution with TP/SL position management |
| 1:22 | 221 tests · 0 failures · AI out of the hot path · Guardian in the middle |

---

## Recording Notes

- **Resolution:** 1920×1080, 60fps
- **Browser:** Chrome, dark mode
- **Backend:** `npm run start:curvesniper` on port 3001
- **Frontend:** `npm run dev` on port 3000
- **Network:** Real BSC mainnet traffic (the monitor is watching live TokenManager2 events)
- **Sound:** Record voiceover separately and overlay in editing
- **Length:** Aim for 90 seconds; hard cap at 120 seconds
