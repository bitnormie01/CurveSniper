import { describe, it, expect } from 'vitest';
import { buildScoringMessages } from '../prompt.js';
import type { ScoreInput } from '../types.js';
import type { Address } from 'viem';

describe('buildScoringMessages', () => {
  const dummyInput: ScoreInput = {
    launch: {
      tokenAddress: '0x1111111111111111111111111111111111111111' as Address,
      creator: '0x3333333333333333333333333333333333333333' as Address,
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
      graduationProgress: 10 / 24,
      fillVelocity: 2,
      uniqueBuyers: 5,
      whaleConcentration: 0.3,
      totalBuys: 10,
      totalSells: 2,
      lastUpdatedAt: 1300000, // +300k ms = 5 mins
      lastUpdatedBlock: 12350n,
      liquidityAdded: false,
    },
  };

  it('Returns exactly 2 messages', () => {
    const msgs = buildScoringMessages(dummyInput);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[1].role).toBe('user');
  });

  it('System message content contains the exact string', () => {
    const msgs = buildScoringMessages(dummyInput);
    expect(msgs[0].content).toContain('Respond with EXACTLY one JSON object and nothing else');
  });

  it('User message content is valid JSON', () => {
    const msgs = buildScoringMessages(dummyInput);
    expect(() => JSON.parse(msgs[1].content as string)).not.toThrow();
  });

  it('User message JSON contains correct ageMinutes', () => {
    const msgs = buildScoringMessages(dummyInput);
    const parsed = JSON.parse(msgs[1].content as string);
    expect(parsed.ageMinutes).toBe(5);
  });

  it('User message JSON includes maxFundsBnb and graduationProgress', () => {
    const msgs = buildScoringMessages(dummyInput);
    const parsed = JSON.parse(msgs[1].content as string);
    expect(parsed.metrics.maxFundsBnb).toBe(24);
    expect(parsed.metrics.graduationProgress).toBe(10 / 24);
  });
});
