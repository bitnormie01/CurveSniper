import type { Address } from 'viem';

export const PANCAKE_V3_SMART_ROUTER: Address =
  '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4';

export const PANCAKE_V3_FACTORY: Address =
  '0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865';

export const WBNB: Address =
  '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';

export const FEE_TIERS = [100, 500, 2500, 10000] as const;

export const DEFAULT_GRADUATION_THRESHOLD = 75;
export const DEFAULT_TP_MULTIPLE = 2.0;
export const DEFAULT_SL_FRACTION = 0.3;
export const DEFAULT_POLL_INTERVAL_MS = 30_000;
export const DEFAULT_BUY_AMOUNT_BNB = 0.01;
export const DEFAULT_SLIPPAGE_BPS = 1500;
export const DEFAULT_DEADLINE_SECONDS = 180;
export const DEFAULT_MAX_OPEN_POSITIONS = 5;
