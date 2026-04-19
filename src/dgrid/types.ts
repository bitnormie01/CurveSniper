import type { Address } from 'viem';
import type { TokenLaunch, CurveMetrics } from '../fourmeme/types.js';

export type Confidence = 'low' | 'medium' | 'high';

export interface GraduationScore {
  tokenAddress: Address;
  graduationScore: number;       // integer 0..100
  confidence: Confidence;
  reasoning: string;             // max 100 chars
  redFlags: readonly string[];
  scoredAt: number;              // unix ms
  modelUsed: string;             // e.g. 'openai/gpt-4o'
  source: 'dgrid' | 'fallback';  // 'fallback' when LLM failed and we defaulted to 0
}

export interface ScoreInput {
  launch: TokenLaunch;
  metrics: CurveMetrics;
}

export interface DGridClientOptions {
  apiKey: string;                // required
  baseURL?: string;              // default: 'https://api.dgrid.ai/v1'
  model?: string;                // default: 'openai/gpt-4o'
  timeoutMs?: number;            // default: 5000
  appReferer?: string;           // optional HTTP-Referer
  appTitle?: string;             // optional X-Title
}

export interface ScoreCache {
  has(tokenAddress: Address): boolean;
  get(tokenAddress: Address): GraduationScore | undefined;
  set(tokenAddress: Address, score: GraduationScore): void;
  clear(): void;
  size(): number;
}
