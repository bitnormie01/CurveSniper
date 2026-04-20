import type { Address } from 'viem';

// Four.meme TokenManager2 — the single proxy that handles creates, buys, sells,
// and emits graduation via LiquidityAdded. There is NO per-token curve contract.
export const FOUR_MEME_TOKEN_MANAGER: Address =
  '0x5c952063c7fc8610FFDB798152D69F0B9550762b';

// Four.meme TokenManagerHelper3 — view-only wrapper. getTokenInfo(token) returns
// funds (BNB raised) and maxFunds (per-token graduation target).
export const FOUR_MEME_HELPER3: Address =
  '0xF251F83e40a78868FcfA3FA4599Dad6494E46034';

// Polling fallback for tokens we're tracking. Events are push-based via
// watchContractEvent; this interval is only used for the helper3 getTokenInfo
// sweep that reconciles state in case events are missed.
export const CURVE_POLL_INTERVAL_MS = 15_000;

// Hard cap so we don't leak memory tracking every launch forever.
export const MAX_TRACKED_TOKENS_DEFAULT = 500;
