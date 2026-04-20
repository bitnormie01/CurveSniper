import { describe, it, expect, vi } from 'vitest';
import { scoreOnce } from '../scoreOnce.js';
import { InMemoryScoreCache } from '../cache.js';
import type { DGridScorer } from '../scorer.js';
import type { ScoreInput, GraduationScore } from '../types.js';
import type { Address } from 'viem';

describe('scoreOnce', () => {
  const dummyScore: GraduationScore = {
    tokenAddress: '0x123' as Address,
    graduationScore: 50,
    confidence: 'low',
    reasoning: '',
    redFlags: [],
    scoredAt: 100,
    modelUsed: 'model',
    source: 'dgrid',
  };

  const dummyInput: ScoreInput = {
    launch: {
      tokenAddress: '0x111' as Address,
      creator: '0x333' as Address,
      name: 'Test Token',
      symbol: 'TEST',
      totalSupply: 1000n,
      launchFee: 0n,
      launchedAt: 1000000,
      launchBlock: 12345n,
      launchTxHash: '0xabc' as any,
      requestId: 1n,
    },
    metrics: {
      bnbRaised: 10,
      maxFundsBnb: 24,
      graduationProgress: 10/24,
      fillVelocity: 2,
      uniqueBuyers: 5,
      whaleConcentration: 0.3,
      totalBuys: 10,
      totalSells: 2,
      lastUpdatedAt: 1300000,
      lastUpdatedBlock: 12350n,
      liquidityAdded: false,
    },
  };

  const dummyFallbackScore: GraduationScore = { ...dummyScore, source: 'fallback', graduationScore: 0 };

  it('First call → scorer invoked once, result stored in cache', async () => {
    const mockScore = vi.fn().mockResolvedValue(dummyScore);
    const mockScorer = { score: mockScore } as unknown as DGridScorer;
    const cache = new InMemoryScoreCache();

    const result = await scoreOnce(dummyInput, { scorer: mockScorer, cache });
    expect(mockScore).toHaveBeenCalledTimes(1);
    expect(result).toBe(dummyScore);
    expect(cache.has('0x111' as Address)).toBe(true);
  });

  it('Second call with same token address → scorer NOT invoked, cached result returned', async () => {
    const mockScore = vi.fn().mockResolvedValue(dummyScore);
    const mockScorer = { score: mockScore } as unknown as DGridScorer;
    const cache = new InMemoryScoreCache();

    const r1 = await scoreOnce(dummyInput, { scorer: mockScorer, cache });
    const r2 = await scoreOnce(dummyInput, { scorer: mockScorer, cache });

    expect(mockScore).toHaveBeenCalledTimes(1);
    expect(r1).toBe(dummyScore);
    expect(r2).toBe(dummyScore);
  });

  it('Fallback results are cached — second call after a failure does not re-invoke scorer', async () => {
    const mockScore = vi.fn().mockResolvedValue(dummyFallbackScore);
    const mockScorer = { score: mockScore } as unknown as DGridScorer;
    const cache = new InMemoryScoreCache();

    await scoreOnce(dummyInput, { scorer: mockScorer, cache });
    await scoreOnce(dummyInput, { scorer: mockScorer, cache });

    expect(mockScore).toHaveBeenCalledTimes(1);
  });

  it('Different token addresses → each triggers a separate scorer call', async () => {
    const mockScore = vi.fn().mockResolvedValue(dummyScore);
    const mockScorer = { score: mockScore } as unknown as DGridScorer;
    const cache = new InMemoryScoreCache();

    await scoreOnce(dummyInput, { scorer: mockScorer, cache });

    const input2 = { ...dummyInput, launch: { ...dummyInput.launch, tokenAddress: '0x222' as Address } };
    await scoreOnce(input2, { scorer: mockScorer, cache });

    expect(mockScore).toHaveBeenCalledTimes(2);
  });
});
