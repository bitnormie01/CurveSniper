import type { Address, Hash } from 'viem';

export type PositionStatus =
  | 'open'
  | 'closed_tp'
  | 'closed_sl'
  | 'closed_manual'
  | 'failed';

export interface Position {
  tokenAddress: Address;
  poolAddress: Address;
  feeTier: number;                // e.g. 2500
  entryPriceBnb: number;          // BNB per 1 meme token
  amountTokens: bigint;           // raw token units (wei-equivalent)
  takeProfitBnb: number;
  stopLossBnb: number;
  openedAt: number;               // unix ms
  closedAt?: number;              // unix ms
  buyTxHash: Hash;
  sellTxHash?: Hash;
  exitPriceBnb?: number;
  status: PositionStatus;
  realizedPnlBnb?: number;        // bnbOut - bnbIn (post-close)
}

export type ExecutionDecision =
  | { kind: 'allowed' }
  | { kind: 'blocked_autonomous_off' }
  | { kind: 'blocked_low_score'; score: number; threshold: number }
  | { kind: 'blocked_unsafe'; reason: string }
  | { kind: 'blocked_no_pool' }
  | { kind: 'blocked_dead_pool' }
  | { kind: 'blocked_other'; reason: string };

export type ExecutionResult =
  | { ok: true; position: Position }
  | { ok: false; decision: ExecutionDecision };

export interface GuardianVerdict {
  isSafeToExecute: boolean;
  score: number;            // 0..100
  reason?: string;          // human-readable when blocked
}

export interface BuyRequest {
  tokenAddress: Address;
  amountBnb: number;              // default from env BUY_AMOUNT_BNB
  slippageBps: number;            // default 1500 (15%)
  deadlineSeconds: number;        // default 180
  graduationScore: number;        // 0..100 from DGrid
  guardian: GuardianVerdict;
}

export interface AgentConfig {
  autonomousMode: boolean;
  graduationThreshold: number;    // default 75
  takeProfitMultiple: number;     // default 2.0
  stopLossFraction: number;       // default 0.3  (−30%)
  pollIntervalMs: number;         // default 30_000
  defaultBuyAmountBnb: number;    // from BUY_AMOUNT_BNB, default 0.01
  defaultSlippageBps: number;     // default 1500
  defaultDeadlineSeconds: number; // default 180
  maxPositionsOpen: number;       // default 5
}

export type AgentEventMap = {
  position_opened: [Position];
  position_closed: [Position];
  position_poll: [Position, { currentPriceBnb: number }];
  execution_blocked: [{ tokenAddress: Address; decision: ExecutionDecision }];
  error: [{ stage: string; message: string; tokenAddress?: Address }];
};
