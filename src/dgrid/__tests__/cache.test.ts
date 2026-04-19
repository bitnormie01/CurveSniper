import { describe, it, expect } from 'vitest';
import { InMemoryScoreCache } from '../cache.js';
import type { GraduationScore } from '../types.js';
import type { Address } from 'viem';

describe('InMemoryScoreCache', () => {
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

  it('has/get return false/undefined for missing key', () => {
    const cache = new InMemoryScoreCache();
    expect(cache.has('0xabc' as Address)).toBe(false);
    expect(cache.get('0xabc' as Address)).toBe(undefined);
  });

  it('After set, has is true and get returns the stored score', () => {
    const cache = new InMemoryScoreCache();
    cache.set('0xabc' as Address, dummyScore);
    expect(cache.has('0xabc' as Address)).toBe(true);
    expect(cache.get('0xabc' as Address)).toBe(dummyScore);
  });

  it('Address keying is case-insensitive', () => {
    const cache = new InMemoryScoreCache();
    cache.set('0xAbCDeF' as Address, dummyScore);
    expect(cache.has('0xabcdef' as Address)).toBe(true);
    expect(cache.has('0xABCDEF' as Address)).toBe(true);
    expect(cache.get('0xabcdef' as Address)).toBe(dummyScore);
    expect(cache.get('0xABCDEF' as Address)).toBe(dummyScore);
  });

  it('clear() empties the cache', () => {
    const cache = new InMemoryScoreCache();
    cache.set('0xabc' as Address, dummyScore);
    cache.clear();
    expect(cache.size()).toBe(0);
    expect(cache.has('0xabc' as Address)).toBe(false);
  });

  it('size() is accurate after sets and deletes', () => {
    const cache = new InMemoryScoreCache();
    expect(cache.size()).toBe(0);
    cache.set('0x1' as Address, dummyScore);
    expect(cache.size()).toBe(1);
    cache.set('0x2' as Address, dummyScore);
    expect(cache.size()).toBe(2);
    // overwrite doesn't increase size
    cache.set('0x1' as Address, dummyScore);
    expect(cache.size()).toBe(2);
    cache.clear();
    expect(cache.size()).toBe(0);
  });

  it('Eviction: evicts oldest insert when exceeding maxEntries', () => {
    const cache = new InMemoryScoreCache(3);
    cache.set('0x1' as Address, dummyScore);
    cache.set('0x2' as Address, dummyScore);
    cache.set('0x3' as Address, dummyScore);
    expect(cache.size()).toBe(3);
    
    // 4th insert causes eviction of '0x1'
    cache.set('0x4' as Address, dummyScore);
    expect(cache.size()).toBe(3);
    
    expect(cache.has('0x1' as Address)).toBe(false);
    expect(cache.has('0x2' as Address)).toBe(true);
    expect(cache.has('0x3' as Address)).toBe(true);
    expect(cache.has('0x4' as Address)).toBe(true);
  });
});
