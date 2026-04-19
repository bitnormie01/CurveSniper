import type { Address } from 'viem';
import type { GraduationScore, ScoreCache } from './types.js';

export class InMemoryScoreCache implements ScoreCache {
  private cache: Map<Address, GraduationScore>;
  private maxEntries: number;

  constructor(maxEntries: number = 1000) {
    this.cache = new Map();
    this.maxEntries = maxEntries;
  }

  has(tokenAddress: Address): boolean {
    return this.cache.has(tokenAddress.toLowerCase() as Address);
  }

  get(tokenAddress: Address): GraduationScore | undefined {
    return this.cache.get(tokenAddress.toLowerCase() as Address);
  }

  set(tokenAddress: Address, score: GraduationScore): void {
    const key = tokenAddress.toLowerCase() as Address;
    
    // If overwriting, remove and re-insert to keep insertion order correct mentally,
    // though Map insertion handles overwrite in place, the eviction rule cares about size.
    // If we overwrite we might want to keep it fresh, but size won't increase, so it's fine.
    
    this.cache.set(key, score);

    if (this.cache.size > this.maxEntries) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {
        this.cache.delete(firstKey);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }
}
