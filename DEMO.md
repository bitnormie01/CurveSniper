# CurveSniper — 90-second demo script

## Shot list

1. **(0:00–0:10)** Title card: "CurveSniper — Autonomous Four.meme graduation sniper on BNB Chain"
2. **(0:10–0:25)** Architecture diagram (static image), voiceover reads the four-stage pipeline.
3. **(0:25–0:45)** Dashboard live: Live Curves panel fills with real Four.meme launches; show the score badges appearing.
4. **(0:45–0:60)** Zoom on the Decision Log: highlight a SCORED entry, a SKIPPED_LOW_SCORE, a BLOCKED_UNSAFE.
5. **(0:60–0:75)** Autonomous toggle off → on. Show the config_changed event in the log.
6. **(0:75–0:90)** Outro card: "Fail-closed. AI out of the hot path. Built on Guardian Protocol."

## Voiceover script

Four.meme launches hundreds of meme tokens a day on BNB Chain. Most
will never graduate. The best entry price is the graduation moment
itself — but no human can watch five hundred curves at once.

CurveSniper does.

It watches every new launch via direct BSC RPC with viem, scores each
one once with GPT-4o through DGrid, and waits for the bonding curve to
hit eighteen BNB. At that moment — and only at that moment — it runs
Guardian Protocol's four-analyzer safety gate. If Guardian says safe
and autonomous mode is on, CurveSniper buys through PancakeSwap V3 and
opens a position with a two-x take-profit and thirty-percent stop-loss.

The AI is never in the execution path. Every trade passes through four
independent kill switches. If any one fails, the trade is blocked.

Observe-only by default. You flip the switch.

## Caption lines (for silent playback)

- 0:00 "CurveSniper — autonomous Four.meme sniper"
- 0:10 "Monitor every launch via BSC RPC + viem"
- 0:18 "GPT-4o scores graduation probability, once per token"
- 0:25 "At 18 BNB raised — graduation moment"
- 0:33 "Guardian Protocol's 4-analyzer safety gate"
- 0:40 "4 independent kill switches before any BNB leaves the wallet"
- 0:50 "Live decision log — every action, every block"
- 0:60 "Autonomous mode: off by default"
- 0:75 "AI out of the hot path. Guardian in the middle."
- 0:85 "CurveSniper · Four.meme AI Sprint · BNB Chain"
