import { randomUUID } from 'node:crypto';
import type { Address, Hash } from 'viem';
import type { DecisionAction, DecisionLogEntry } from './types.js';

export function makeDecision(params: {
  tokenAddress: Address;
  tokenSymbol?: string;
  action: DecisionAction;
  graduationScore?: number;
  guardianScore?: number;
  reason?: string;
  txHash?: Hash;
}): DecisionLogEntry {
  return {
    id: randomUUID(),
    timestamp: Date.now(),
    tokenAddress: params.tokenAddress,
    tokenSymbol: params.tokenSymbol,
    action: params.action,
    graduationScore: params.graduationScore,
    guardianScore: params.guardianScore,
    reason: params.reason,
    txHash: params.txHash,
  };
}
