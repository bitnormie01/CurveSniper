export type Address = `0x${string}`;
export type Hash = `0x${string}`;

export interface TokenLaunch {
  tokenAddress: Address;
  creator: Address;
  name: string;
  symbol: string;
  totalSupply: string;   // bigint-as-string
  launchFee: string;     // bigint-as-string
  launchedAt: number;
  launchBlock: string;   // bigint-as-string
  launchTxHash: Hash;
  requestId: string;     // bigint-as-string
}

export interface CurveMetrics {
  bnbRaised: number;
  maxFundsBnb: number;
  graduationProgress: number;
  fillVelocity: number;
  uniqueBuyers: number;
  whaleConcentration: number;
  totalBuys: number;
  totalSells: number;
  lastUpdatedAt: number;
  lastUpdatedBlock: string;
  liquidityAdded: boolean;
}

export type Confidence = 'low' | 'medium' | 'high';

export interface GraduationScore {
  tokenAddress: Address;
  graduationScore: number;
  confidence: Confidence;
  reasoning: string;
  redFlags: readonly string[];
  scoredAt: number;
  modelUsed: string;
  source: 'dgrid' | 'fallback';
}

export interface GuardianVerdict {
  isSafeToExecute: boolean;
  score: number;
  reason?: string;
}

export type PositionStatus =
  | 'open'
  | 'closed_tp'
  | 'closed_sl'
  | 'closed_manual'
  | 'failed';

export interface Position {
  tokenAddress: Address;
  poolAddress: Address;
  feeTier: number;
  entryPriceBnb: number;
  amountTokens: string;       // bigint-as-string
  takeProfitBnb: number;
  stopLossBnb: number;
  openedAt: number;
  closedAt?: number;
  buyTxHash: Hash;
  sellTxHash?: Hash;
  exitPriceBnb?: number;
  status: PositionStatus;
  realizedPnlBnb?: number;
}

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
  id: string;
  timestamp: number;
  tokenAddress: Address;
  tokenSymbol?: string;
  action: DecisionAction;
  graduationScore?: number;
  guardianScore?: number;
  reason?: string;
  txHash?: Hash;
}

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

export interface HealthResponse {
  ok: boolean;
  uptimeMs: number;
  stats: OrchestratorStats;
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
