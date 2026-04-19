import type { Address, Hash } from 'viem';

export type TokenId = Address;

export interface TokenLaunch {
  tokenAddress: Address;
  curveAddress: Address;      // bonding-curve contract
  creator: Address;
  name: string;
  symbol: string;
  launchedAt: number;          // unix ms
  launchBlock: bigint;
  launchTxHash: Hash;
}

export interface CurveMetrics {
  bnbRaised: number;           // in BNB, not wei
  fillVelocity: number;        // BNB per minute since launch
  uniqueBuyers: number;
  whaleConcentration: number;  // 0..1 — largest single buyer's BNB / bnbRaised
  totalBuys: number;
  totalSells: number;
  lastUpdatedAt: number;       // unix ms
  lastUpdatedBlock: bigint;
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
  graduatedAt: number;         // unix ms
}

export interface MonitorError {
  type: 'monitor_error';
  tokenAddress?: Address;
  stage: 'factory_watch' | 'curve_poll' | 'log_decode' | 'rpc';
  message: string;
  cause?: unknown;
}

export type MonitorEventMap = {
  launch: [TokenLaunch];
  curve_update: [CurveEvent];
  graduation: [GraduationEvent];
  error: [MonitorError];
};
