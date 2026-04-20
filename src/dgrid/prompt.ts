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

Scoring guidance:
- 0 to 30: very unlikely to graduate (stagnant fill velocity, whale-dominated, suspicious creator)
- 31 to 60: uncertain, could go either way
- 61 to 85: likely to graduate based on current momentum
- 86 to 100: strong graduation signal (healthy velocity, distributed buyers, no red flags)

Weight healthy fillVelocity and high uniqueBuyers positively. Weight whaleConcentration above 0.4 and fillVelocity below 0.1 BNB/min negatively.

If metrics (bnbRaised, fillVelocity, uniqueBuyers, etc.) are all zero, this is a brand new launch with no on-chain activity yet. In this case, score the token based on the "vibe" and "meme-potential" of its Name and Symbol:
- High score (80+): Catchy, trending, or professional-looking meme names/symbols that tap into current trends or culture.
- Medium score (40-79): Decent names with some appeal but nothing standout.
- Low score (<30): Random gibberish, keyboard smashes, or low-effort names with no meme or brand value.
Always provide reasoning about WHY the name/symbol is appealing or not.

Do not round scores to the nearest 5 or 10. Use the full 0-100 scale to reflect subtle differences in meme-vibe, creator reputation (if available), and name appeal. For example, a 78 is different from an 82.`;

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
