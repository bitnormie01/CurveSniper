import type { Address } from 'viem';
import type { GraduationScore, ScoreCache, ScoreInput } from './types.js';
import type { DGridScorer } from './scorer.js';

export interface ScoreOnceOptions {
  scorer: DGridScorer;
  cache: ScoreCache;
}

export async function scoreOnce(
  input: ScoreInput,
  opts: ScoreOnceOptions,
): Promise<GraduationScore> {
  const tokenAddress = input.launch.tokenAddress.toLowerCase() as Address;
  
  if (opts.cache.has(tokenAddress)) {
    return opts.cache.get(tokenAddress)!;
  }

  const result = await opts.scorer.score(input);
  opts.cache.set(tokenAddress, result);
  return result;
}
