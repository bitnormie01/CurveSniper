import { type Address } from 'viem';
import type { TokenLaunch, CurveMetrics } from './types.js';

export interface BuyLog {
  buyer: Address;
  amountBnb: number;
  amountTokens: bigint;
  timestamp: number;
}

export interface SellLog {
  seller: Address;
  amountBnb: number;
  amountTokens: bigint;
  timestamp: number;
}

export function computeMetrics(
  launch: TokenLaunch,
  buys: readonly BuyLog[],
  sells: readonly SellLog[],
  nowMs: number,
  maxFundsBnb: number,
  liquidityAdded: boolean,
): CurveMetrics {
  let bnbRaised = 0;
  let totalBuys = 0;
  let totalSells = 0;
  const uniqueBuyers = new Set<Address>();
  const buyerVolumes = new Map<Address, number>();

  for (const buy of buys) {
    bnbRaised += buy.amountBnb;
    totalBuys++;
    uniqueBuyers.add(buy.buyer);
    buyerVolumes.set(buy.buyer, (buyerVolumes.get(buy.buyer) ?? 0) + buy.amountBnb);
  }

  for (const sell of sells) {
    bnbRaised -= sell.amountBnb;
    totalSells++;
    buyerVolumes.set(sell.seller, (buyerVolumes.get(sell.seller) ?? 0) - sell.amountBnb);
  }

  if (bnbRaised < 0) bnbRaised = 0;

  const ageMinutes = Math.max(0, nowMs - launch.launchedAt) / 60000;
  const fillVelocity = ageMinutes > 0 ? bnbRaised / ageMinutes : 0;

  let totalVolume = 0;
  let maxVolume = 0;
  for (const vol of buyerVolumes.values()) {
     if (vol > 0) {
       totalVolume += vol;
       if (vol > maxVolume) maxVolume = vol;
     }
  }
  const whaleConcentration = totalVolume > 0 ? maxVolume / totalVolume : 0;

  const graduationProgress = maxFundsBnb > 0 ? Math.min(1, bnbRaised / maxFundsBnb) : 0;

  return {
    bnbRaised,
    maxFundsBnb,
    graduationProgress,
    fillVelocity,
    uniqueBuyers: uniqueBuyers.size,
    whaleConcentration,
    totalBuys,
    totalSells,
    lastUpdatedAt: nowMs,
    lastUpdatedBlock: 0n,
    liquidityAdded
  };
}
