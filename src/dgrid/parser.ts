import type { GraduationScore, ScoreInput, Confidence } from './types.js';
import { DGRID_REASONING_MAX_CHARS, DGRID_MAX_RED_FLAGS } from './constants.js';

export type ParseResult =
  | { ok: true; score: GraduationScore }
  | { ok: false; reason: string };

export function parseScoreResponse(
  rawContent: string | null | undefined,
  input: ScoreInput,
  modelUsed: string,
  nowMs: number,
): ParseResult {
  if (!rawContent) {
    return { ok: false, reason: 'empty_response' };
  }

  let contentStr = rawContent.trim();
  
  // Strip code fences
  if (contentStr.startsWith('```')) {
    const endOfFirstLine = contentStr.indexOf('\n');
    if (endOfFirstLine !== -1) {
      contentStr = contentStr.substring(endOfFirstLine + 1).trim();
    }
    if (contentStr.endsWith('```')) {
      contentStr = contentStr.substring(0, contentStr.length - 3).trim();
    }
  }

  let parsed: any;
  try {
    parsed = JSON.parse(contentStr);
  } catch (err) {
    return { ok: false, reason: 'invalid_json' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, reason: 'invalid_json' };
  }

  if (typeof parsed.graduationScore !== 'number' || !Number.isFinite(parsed.graduationScore)) {
    return { ok: false, reason: 'missing_graduation_score' };
  }

  let graduationScore = Math.round(parsed.graduationScore);
  if (graduationScore < 0) graduationScore = 0;
  if (graduationScore > 100) graduationScore = 100;

  let confidence: Confidence = 'low';
  if (typeof parsed.confidence === 'string') {
    const confLower = parsed.confidence.toLowerCase();
    if (confLower === 'low' || confLower === 'medium' || confLower === 'high') {
      confidence = confLower as Confidence;
    }
  }

  let reasoning = '';
  if (typeof parsed.reasoning === 'string') {
    reasoning = parsed.reasoning;
  }
  if (reasoning.length > DGRID_REASONING_MAX_CHARS) {
    reasoning = reasoning.substring(0, DGRID_REASONING_MAX_CHARS);
  }

  let redFlags: string[] = [];
  if (Array.isArray(parsed.redFlags)) {
    redFlags = parsed.redFlags.filter((f: any) => typeof f === 'string');
    redFlags = redFlags.map((f: string) => f.length > 60 ? f.substring(0, 60) : f);
    if (redFlags.length > DGRID_MAX_RED_FLAGS) {
      redFlags = redFlags.slice(0, DGRID_MAX_RED_FLAGS);
    }
  }

  return {
    ok: true,
    score: {
      tokenAddress: input.launch.tokenAddress,
      graduationScore,
      confidence,
      reasoning,
      redFlags,
      scoredAt: nowMs,
      modelUsed,
      source: 'dgrid',
    },
  };
}
