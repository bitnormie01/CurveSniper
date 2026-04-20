import { describe, it, expect } from 'vitest';
import { parseScoreResponse } from '../parser.js';
import type { ScoreInput } from '../types.js';
import type { Address } from 'viem';

describe('parseScoreResponse', () => {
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
      lastUpdatedAt: 1300000,
      lastUpdatedBlock: 12350n,
      liquidityAdded: false,
    },
  };

  it('Valid JSON string → ok: true, fields preserved', () => {
    const raw = JSON.stringify({
      graduationScore: 85,
      confidence: 'high',
      reasoning: 'Looks good',
      redFlags: ['flag1'],
    });
    const res = parseScoreResponse(raw, dummyInput, 'dummy-model', 123);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.score.graduationScore).toBe(85);
      expect(res.score.confidence).toBe('high');
      expect(res.score.reasoning).toBe('Looks good');
      expect(res.score.redFlags).toEqual(['flag1']);
      expect(res.score.source).toBe('dgrid');
      expect(res.score.tokenAddress).toBe(dummyInput.launch.tokenAddress);
    }
  });

  it('Markdown-fenced JSON → stripped and parsed successfully', () => {
    const raw = '```json\n{"graduationScore": 50}\n```';
    const res = parseScoreResponse(raw, dummyInput, 'dummy-model', 123);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.score.graduationScore).toBe(50);
    }
  });

  it('Invalid JSON → { ok: false, reason: "invalid_json" }', () => {
    const res = parseScoreResponse('not json', dummyInput, 'dummy-model', 123);
    expect(res).toEqual({ ok: false, reason: 'invalid_json' });
  });

  it('Empty string / null / undefined → { ok: false, reason: "empty_response" }', () => {
    expect(parseScoreResponse('', dummyInput, 'dummy-model', 123)).toEqual({ ok: false, reason: 'empty_response' });
    expect(parseScoreResponse(null, dummyInput, 'dummy-model', 123)).toEqual({ ok: false, reason: 'empty_response' });
    expect(parseScoreResponse(undefined, dummyInput, 'dummy-model', 123)).toEqual({ ok: false, reason: 'empty_response' });
  });

  it('Missing graduationScore → { ok: false, reason: "missing_graduation_score" }', () => {
    const res = parseScoreResponse('{"confidence": "low"}', dummyInput, 'dummy-model', 123);
    expect(res).toEqual({ ok: false, reason: 'missing_graduation_score' });
  });

  it('graduationScore handles bounds and clamping', () => {
    let res = parseScoreResponse('{"graduationScore": 150}', dummyInput, 'dummy-model', 123);
    expect((res as any).score.graduationScore).toBe(100);

    res = parseScoreResponse('{"graduationScore": -10}', dummyInput, 'dummy-model', 123);
    expect((res as any).score.graduationScore).toBe(0);

    res = parseScoreResponse('{"graduationScore": 73.7}', dummyInput, 'dummy-model', 123);
    expect((res as any).score.graduationScore).toBe(74);
  });

  it('confidence normalization and defaulting', () => {
    let res = parseScoreResponse('{"graduationScore": 50, "confidence": "LOW"}', dummyInput, 'dummy-model', 123);
    expect((res as any).score.confidence).toBe('low');

    res = parseScoreResponse('{"graduationScore": 50, "confidence": "unknown"}', dummyInput, 'dummy-model', 123);
    expect((res as any).score.confidence).toBe('low');
  });

  it('reasoning truncation', () => {
    const longStr = 'a'.repeat(200);
    const res = parseScoreResponse(JSON.stringify({ graduationScore: 50, reasoning: longStr }), dummyInput, 'dummy-model', 123);
    expect((res as any).score.reasoning).toHaveLength(100);
  });

  it('redFlags filtering and truncation', () => {
    const raw = JSON.stringify({ 
      graduationScore: 50, 
      redFlags: [1, "valid", null, "also-valid"] 
    });
    const res = parseScoreResponse(raw, dummyInput, 'dummy-model', 123);
    expect((res as any).score.redFlags).toEqual(['valid', 'also-valid']);

    const manyFlags = Array(20).fill('x');
    const res2 = parseScoreResponse(JSON.stringify({ graduationScore: 50, redFlags: manyFlags }), dummyInput, 'dummy-model', 123);
    expect((res2 as any).score.redFlags).toHaveLength(10);
  });
});
