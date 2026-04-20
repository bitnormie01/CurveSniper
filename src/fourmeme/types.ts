import type { Address, Hash } from 'viem';

export interface TokenLaunch {
  tokenAddress: Address;
  creator: Address;
  name: string;
  symbol: string;
  totalSupply: bigint;
  launchFee: bigint;
  launchedAt: number;      // unix ms (block timestamp)
  launchBlock: bigint;
  launchTxHash: Hash;
  requestId: bigint;
}

export interface CurveMetrics {
  bnbRaised: number;              // in BNB (quote token assumed BNB; skip non-BNB tokens)
  maxFundsBnb: number;             // per-token graduation target
  graduationProgress: number;      // 0..1  (bnbRaised / maxFundsBnb)
  fillVelocity: number;            // BNB per minute since launch
  uniqueBuyers: number;
  whaleConcentration: number;      // 0..1
  totalBuys: number;
  totalSells: number;
  lastUpdatedAt: number;
  lastUpdatedBlock: bigint;
  liquidityAdded: boolean;         // true after LiquidityAdded event
}

export interface CurveEvent {
  type: 'curve_update';
  launch: TokenLaunch;
  metrics: CurveMetrics;
}

export interface GraduationEvent {
  type: 'graduation';
  launch: TokenLaunch;
  metrics: CurveMetrics;
  graduatedAt: number;
  trigger: 'liquidity_added' | 'funds_reached_max';
}

export interface MonitorError {
  type: 'monitor_error';
  tokenAddress?: Address;
  stage: 'factory_watch' | 'purchase_watch' | 'sale_watch' | 'liquidity_watch' | 'helper3' | 'block_fetch';
  message: string;
  cause?: unknown;
}

export type MonitorEventMap = {
  launch: [TokenLaunch];
  curve_update: [CurveEvent];
  graduation: [GraduationEvent];
  error: [MonitorError];
};
