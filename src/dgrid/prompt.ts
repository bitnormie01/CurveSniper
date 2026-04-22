import type { ChatCompletionMessageParam } from 'openai/resources/index.js';
import type { ScoreInput } from './types.js';

export function buildScoringMessages(
  input: ScoreInput,
): ChatCompletionMessageParam[] {
  const systemMessageContent = `You are a DeFi analyst scoring the probability that a Four.meme bonding-curve token on BNB Chain will graduate (funds reaches the token's own maxFunds target (varies per token) and migrate to PancakeSwap).

Respond with EXACTLY one JSON object and nothing else. No markdown fences. No preamble. No trailing text.

Schema:
{
  "graduationScore": integer 0 to 100,
  "confidence": "low" | "medium" | "high",
  "reasoning": string, max 100 characters,
  "redFlags": array of short strings (each under 60 chars), zero to ten items
}

Scoring Instructions:
1. EVALUATION REGIME:
   - If metrics are ZERO: You are a 'Vibe Analyst'. Score based 100% on the Name and Symbol. 
     * BASELINE: A generic but clean name starts at 50.
     * PREMIUM (70-90): Trending memes, catchy/funny concepts, or professional branding (e.g., 'CHAD', 'SpacePepe', 'MoonRat').
     * TRASH (0-20): Keyboard mashes (asdf), strings of numbers, or offensive/low-effort gibberish.
   - If metrics are NON-ZERO: You are a 'Momentum Analyst'. Weigh Fill Velocity and Unique Buyers at 80% of the score.

2. GRANULARITY:
   - Use the full 0-100 scale. 
   - AVOID multiples of 5 or 10. We want precise numbers like 72, 84, 19, 43.
   - A score of 75 is the 'Buy Trigger'. Be decisive. If it looks like a winner, push it above 75.

3. OUTPUT:
   - Return a single integer. 
   - In your 'reasoning', briefly mention if you are scoring based on 'Vibe' or 'Momentum'.`;

  const ageMinutes = Math.round(((input.metrics.lastUpdatedAt - input.launch.launchedAt) / 60_000) * 100) / 100;

  const userMessageJson = {
    token: {
      address: input.launch.tokenAddress,
      name: input.launch.name,
      symbol: input.launch.symbol,
    },
    launchedAtUnixMs: input.launch.launchedAt,
    ageMinutes,
    metrics: {
      bnbRaised: input.metrics.bnbRaised,
      maxFundsBnb: input.metrics.maxFundsBnb,
      graduationProgress: input.metrics.graduationProgress,
      fillVelocityBnbPerMin: input.metrics.fillVelocity,
      uniqueBuyers: input.metrics.uniqueBuyers,
      whaleConcentration: input.metrics.whaleConcentration,
      totalBuys: input.metrics.totalBuys,
      totalSells: input.metrics.totalSells,
    },
  };

  return [
    { role: 'system', content: systemMessageContent },
    { role: 'user', content: JSON.stringify(userMessageJson, null, 0) },
  ];
}
