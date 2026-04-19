import type { GraduationScore, ScoreInput } from './types.js';
import type { ResolvedDGridConfig } from './client.js';
import { buildScoringMessages } from './prompt.js';
import { parseScoreResponse } from './parser.js';

export class DGridScorer {
  private config: ResolvedDGridConfig;

  constructor(config: ResolvedDGridConfig) {
    this.config = config;
  }

  async score(input: ScoreInput): Promise<GraduationScore> {
    const messages = buildScoringMessages(input);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.config.client.chat.completions.create(
        {
          model: this.config.model,
          messages,
          temperature: 0.2,
          max_tokens: 300,
          response_format: { type: 'json_object' },
        },
        { signal: controller.signal }
      );

      clearTimeout(timeoutId);

      const rawContent = response.choices[0]?.message?.content;
      const parsed = parseScoreResponse(rawContent, input, this.config.model, Date.now());

      if (parsed.ok) {
        return parsed.score;
      }

      return this.createFallback(input);
    } catch (err) {
      return this.createFallback(input);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private createFallback(input: ScoreInput): GraduationScore {
    return {
      tokenAddress: input.launch.tokenAddress,
      graduationScore: 0,
      confidence: 'low',
      reasoning: 'dgrid_unavailable',
      redFlags: [],
      scoredAt: Date.now(),
      modelUsed: this.config.model,
      source: 'fallback',
    };
  }
}
