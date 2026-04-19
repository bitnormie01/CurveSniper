import type { Address, Hash } from 'viem';
import type {
  TokenLaunch, CurveMetrics, GraduationEvent, MonitorError,
} from '../fourmeme/types.js';
import type { GraduationScore } from '../dgrid/types.js';
import type {
  Position, ExecutionDecision, GuardianVerdict,
} from '../execution/types.js';

export type DecisionAction =
  | 'SCORED'
  | 'SKIPPED_LOW_SCORE'
  | 'GUARDIAN_CHECKED'
  | 'BLOCKED_UNSAFE'
  | 'BLOCKED_AUTONOMOUS_OFF'
  | 'BOUGHT'
  | 'BUY_FAILED'
  | 'POSITION_CLOSED_TP'
  | 'POSITION_CLOSED_SL'
  | 'POSITION_CLOSED_FAILED'
  | 'ERROR';

export interface DecisionLogEntry {
  id: string;                 // uuid v4
  timestamp: number;          // unix ms
  tokenAddress: Address;
  tokenSymbol?: string;
  action: DecisionAction;
  graduationScore?: number;
  guardianScore?: number;
  reason?: string;
  txHash?: Hash;
}

export type StreamEvent =
  | { kind: 'curve_update'; launch: TokenLaunch; metrics: CurveMetrics }
  | { kind: 'graduation';   launch: TokenLaunch; metrics: CurveMetrics }
  | { kind: 'score';        tokenAddress: Address; score: GraduationScore }
  | { kind: 'guardian';     tokenAddress: Address; verdict: GuardianVerdict }
  | { kind: 'decision';     entry: DecisionLogEntry }
  | { kind: 'position_opened'; position: Position }
  | { kind: 'position_closed'; position: Position }
  | { kind: 'position_poll';   position: Position; currentPriceBnb: number }
  | { kind: 'config_changed'; config: RuntimeConfig }
  | { kind: 'error'; stage: string; message: string; tokenAddress?: Address };

export interface RuntimeConfig {
  autonomousMode: boolean;
  buyAmountBnb: number;
  graduationThreshold: number;
}

export interface OrchestratorStats {
  tokensTracked: number;
  tokensScored: number;
  tokensGraduated: number;
  buysAttempted: number;
  buysSucceeded: number;
  buysFailed: number;
  positionsOpen: number;
  startedAt: number;
}
