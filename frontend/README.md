# CurveSniper Dashboard

Next.js 14 + Tailwind dashboard for the CurveSniper orchestrator.

## Dev

```bash
cp .env.local.example .env.local
# Edit BACKEND_URL if the orchestrator isn't on 127.0.0.1:3001
npm install
npm run dev
```

Open http://localhost:3000. The dashboard connects to the backend via
same-origin `/api/*` requests, proxied by Next's dev rewrites to
`BACKEND_URL`.

## Build

```bash
npm run build
npm start
```

## Test

```bash
npm test
```

## Panels

- **Live Curves** — all Four.meme tokens the orchestrator is tracking, with bonding-curve progress, fill velocity, graduation score badge, Guardian verdict.
- **Decision Log** — every action the orchestrator took (scored, blocked, bought, closed).
- **Positions** — open positions with live P&L, plus recent closed positions.
- **Controls** — autonomous mode toggle, buy amount, graduation threshold.

The dashboard never holds the executor private key. All buy/sell
decisions happen server-side. The UI only reads state and toggles
config via `POST /api/config`.
