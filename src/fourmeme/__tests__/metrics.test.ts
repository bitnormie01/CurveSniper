import { describe, it, expect } from 'vitest';
import { computeMetrics } from '../metrics.js';
import type { TokenLaunch } from '../types.js';
import { zeroAddress } from 'viem';

describe('computeMetrics', () => {
  const launch: TokenLaunch = {
    tokenAddress: '0x123',
    creator: zeroAddress,
    name: 'Test',
    symbol: 'TST',
    totalSupply: 1000n,
    launchFee: 0n,
    launchedAt: 1000,
    launchBlock: 1n,
    launchTxHash: '0xabc',
    requestId: 1n
  };

  it('computes metrics basic case 1-8 equivalence', () => {
    const buys = [
      { buyer: '0xaaa' as const, amountBnb: 12, amountTokens: 10n, timestamp: 2000 },
      { buyer: '0xbbb' as const, amountBnb: 12, amountTokens: 10n, timestamp: 3000 }
    ];
    const metrics = computeMetrics(launch, buys, [], 4000, 24, false);
    
    expect(metrics.bnbRaised).toBe(24);
    expect(metrics.maxFundsBnb).toBe(24);
    expect(metrics.graduationProgress).toBe(1);
    expect(metrics.uniqueBuyers).toBe(2);
    expect(metrics.totalBuys).toBe(2);
    expect(metrics.liquidityAdded).toBe(false);
  });

  it('bnbRaised: 24, maxFundsBnb: 24, liquidityAdded: true -> graduationProgress: 1, output liquidityAdded: true', () => {
    const metrics = computeMetrics(launch, [{ buyer: '0xaaa' as const, amountBnb: 24, amountTokens: 10n, timestamp: 2000 }], [], 2000, 24, true);
    expect(metrics.graduationProgress).toBe(1);
    expect(metrics.liquidityAdded).toBe(true);
  });

  it('bnbRaised: 10, maxFundsBnb: 0 (edge case) -> graduationProgress: 0, no NaN', () => {
    const metrics = computeMetrics(launch, [{ buyer: '0xaaa' as const, amountBnb: 10, amountTokens: 10n, timestamp: 2000 }], [], 2000, 0, false);
    expect(metrics.graduationProgress).toBe(0);
    expect(metrics.bnbRaised).toBe(10);
  });
});
