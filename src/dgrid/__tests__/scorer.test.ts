import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DGridScorer } from '../scorer.js';
import type { ScoreInput } from '../types.js';
import type { ResolvedDGridConfig } from '../client.js';
import type { Address } from 'viem';

describe('DGridScorer', () => {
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

  let mockCreate: any;
  let config: ResolvedDGridConfig;

  beforeEach(() => {
    mockCreate = vi.fn();
    config = {
      client: {
        chat: {
          completions: {
            create: mockCreate,
          },
        },
      } as any,
      model: 'openai/gpt-4o',
      timeoutMs: 5000,
    };
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Happy path: returns source: "dgrid" with expected score', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{
        message: { content: JSON.stringify({ graduationScore: 90 }) }
      }]
    });

    const scorer = new DGridScorer(config);
    const result = await scorer.score(dummyInput);
    
    expect(result.source).toBe('dgrid');
    expect(result.graduationScore).toBe(90);
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('Create throws generic error → returns fallback', async () => {
    mockCreate.mockRejectedValueOnce(new Error('API Down'));

    const scorer = new DGridScorer(config);
    const result = await scorer.score(dummyInput);
    
    expect(result.source).toBe('fallback');
    expect(result.graduationScore).toBe(0);
    expect(result.reasoning).toBe('dgrid_unavailable');
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('Create returns malformed JSON content → returns fallback', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{
        message: { content: 'not json' }
      }]
    });

    const scorer = new DGridScorer(config);
    const result = await scorer.score(dummyInput);
    
    expect(result.source).toBe('fallback');
    expect(result.graduationScore).toBe(0);
  });

  it('Create returns empty content → returns fallback', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{
        message: { content: '' }
      }]
    });

    const scorer = new DGridScorer(config);
    const result = await scorer.score(dummyInput);
    
    expect(result.source).toBe('fallback');
    expect(result.graduationScore).toBe(0);
  });

  it('Timeout: aborts and returns fallback', async () => {
    vi.useFakeTimers();
    
    mockCreate.mockImplementation(async (_opts: any, { signal }: any) => {
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('AbortError')));
      });
    });

    const scorer = new DGridScorer(config);
    const scorePromise = scorer.score(dummyInput);
    
    vi.advanceTimersByTimeAsync(5001);
    
    const result = await scorePromise;
    expect(result.source).toBe('fallback');
    expect(result.graduationScore).toBe(0);
    expect(result.modelUsed).toBe('openai/gpt-4o');

    vi.useRealTimers();
  });
});
