import OpenAI from 'openai';
import type { DGridClientOptions } from './types.js';
import {
  DGRID_DEFAULT_BASE_URL,
  DGRID_DEFAULT_MODEL,
  DGRID_DEFAULT_TIMEOUT_MS,
} from './constants.js';

export interface ResolvedDGridConfig {
  client: OpenAI;
  model: string;
  timeoutMs: number;
}

export function createDGridClient(opts: DGridClientOptions): ResolvedDGridConfig {
  if (!opts.apiKey) {
    throw new Error('DGRID_API_KEY is required');
  }

  const defaultHeaders: Record<string, string> = {};
  if (opts.appReferer) {
    defaultHeaders['HTTP-Referer'] = opts.appReferer;
  }
  if (opts.appTitle) {
    defaultHeaders['X-Title'] = opts.appTitle;
  }

  const client = new OpenAI({
    apiKey: opts.apiKey,
    baseURL: opts.baseURL ?? DGRID_DEFAULT_BASE_URL,
    defaultHeaders: Object.keys(defaultHeaders).length > 0 ? defaultHeaders : undefined,
  });

  return {
    client,
    model: opts.model ?? DGRID_DEFAULT_MODEL,
    timeoutMs: opts.timeoutMs ?? DGRID_DEFAULT_TIMEOUT_MS,
  };
}
