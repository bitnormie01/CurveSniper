/**
 * Guardian integration for the orchestrator.
 *
 * Uses the existing evaluateTrade() from src/index.ts. Signature:
 *   evaluateTrade(request: GuardianEvaluationRequest): Promise<GuardianEvaluationResponse>
 *
 * GuardianEvaluationResponse contains:
 *   - isSafeToExecute: boolean
 *   - safetyScore.overall: number (0-100)
 *   - flags: RiskFlag[] (with code, severity, message, source)
 */

import type { Address } from 'viem';
import type { GuardianVerdict } from '../execution/types.js';
import { evaluateTrade } from '../index.js';
import { WBNB } from '../execution/constants.js';

export interface GuardianInput {
  tokenAddress: Address;
  amountBnb: number;
}

/**
 * Run the Guardian Protocol evaluation pipeline for a meme token.
 * Returns a minimal GuardianVerdict. Fail-closed: any error → block.
 */
export async function runGuardian(input: GuardianInput): Promise<GuardianVerdict> {
  try {
    const amountWei = BigInt(Math.floor(input.amountBnb * 1e18)).toString();

    const result = await evaluateTrade({
      tokenIn: WBNB,
      tokenOut: input.tokenAddress,
      amountRaw: amountWei,
      userAddress: '0x0000000000000000000000000000000000000001',
      chainId: 56,
    });

    const reason = result.isSafeToExecute
      ? undefined
      : result.flags
          .filter((f) => f.severity === 'critical' || f.severity === 'high')
          .map((f) => f.message)
          .join(', ')
          .slice(0, 200) || 'guardian_blocked';

    return {
      isSafeToExecute: result.isSafeToExecute,
      score: result.safetyScore.overall,
      reason,
    };
  } catch {
    return { isSafeToExecute: false, score: 0, reason: 'guardian_error' };
  }
}
