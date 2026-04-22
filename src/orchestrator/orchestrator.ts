import { EventEmitter } from 'node:events';
import type { Address } from 'viem';
import type { TokenLaunch, CurveMetrics, CurveEvent, GraduationEvent, MonitorError } from '../fourmeme/types.js';
import type { DGridScorer } from '../dgrid/scorer.js';
import type { ScoreCache, ScoreInput } from '../dgrid/types.js';
import { scoreOnce } from '../dgrid/scoreOnce.js';
import type { ExecutionAgent } from '../execution/agent.js';
import type { PositionManager } from '../execution/positionManager.js';
import type { Position, ExecutionDecision } from '../execution/types.js';
import { OrchestratorEventBus } from './eventBus.js';
import { RuntimeConfigStore } from './configStore.js';
import type { OrchestratorStats, RuntimeConfig } from './types.js';
import { makeDecision } from './decisionLog.js';
import { runGuardian } from './guardian.js';
import { logger } from '../utils/logger.js';

/**
 * FourMemeMonitor interface — minimal definition so we don't import
 * the concrete class (which may not exist yet / has heavy deps).
 */
export interface MonitorLike extends EventEmitter {
  start(): Promise<void>;
  stop(): Promise<void>;
  getTrackedTokens(): readonly TokenLaunch[];
  getMetrics(tokenAddress: Address): CurveMetrics | undefined;
}

export interface OrchestratorOptions {
  monitor: MonitorLike;
  scorer: DGridScorer;
  scoreCache: ScoreCache;
  agent: ExecutionAgent;
  positions: PositionManager;
  bus: OrchestratorEventBus;
  config: RuntimeConfigStore;
}

export class Orchestrator {
  private monitor: MonitorLike;
  private scorer: DGridScorer;
  private scoreCache: ScoreCache;
  private agent: ExecutionAgent;
  private positions: PositionManager;
  private bus: OrchestratorEventBus;
  private config: RuntimeConfigStore;
  private stats: OrchestratorStats;

  constructor(opts: OrchestratorOptions) {
    this.monitor = opts.monitor;
    this.scorer = opts.scorer;
    this.scoreCache = opts.scoreCache;
    this.agent = opts.agent;
    this.positions = opts.positions;
    this.bus = opts.bus;
    this.config = opts.config;

    this.stats = {
      tokensTracked: 0,
      tokensScored: 0,
      tokensGraduated: 0,
      buysAttempted: 0,
      buysSucceeded: 0,
      buysFailed: 0,
      positionsOpen: 0,
      startedAt: 0,
    };
  }

  async start(): Promise<void> {
    this.stats.startedAt = Date.now();

    // ---- Monitor events ----
    this.monitor.on('launch', (launch: TokenLaunch) => {
      void this.handleLaunch(launch);
    });

    this.monitor.on('curve_update', (event: CurveEvent) => {
      this.bus.publish({
        kind: 'curve_update',
        launch: event.launch,
        metrics: event.metrics,
      });
    });

    this.monitor.on('graduation', (event: GraduationEvent) => {
      this.stats.tokensGraduated++;
      void this.handleGraduation(event);
    });

    this.monitor.on('error', (error: MonitorError) => {
      this.bus.publish({
        kind: 'error',
        stage: 'monitor',
        message: error.message,
        tokenAddress: error.tokenAddress as Address | undefined,
      });
    });

    // ---- Agent events ----
    this.agent.on('position_opened', (position: Position) => {
      this.bus.publish({ kind: 'position_opened', position });
    });

    this.agent.on('position_closed', (position: Position) => {
      let action: 'POSITION_CLOSED_TP' | 'POSITION_CLOSED_SL' | 'POSITION_CLOSED_FAILED';
      if (position.status === 'closed_tp') action = 'POSITION_CLOSED_TP';
      else if (position.status === 'closed_sl') action = 'POSITION_CLOSED_SL';
      else action = 'POSITION_CLOSED_FAILED';

      this.bus.publish({ kind: 'position_closed', position });
      this.bus.publish({
        kind: 'decision',
        entry: makeDecision({
          tokenAddress: position.tokenAddress,
          action,
          txHash: position.sellTxHash,
        }),
      });
    });

    this.agent.on('position_poll', (position: Position, data: { currentPriceBnb: number }) => {
      this.bus.publish({
        kind: 'position_poll',
        position,
        currentPriceBnb: data.currentPriceBnb,
      });
    });

    this.agent.on('execution_blocked', (data: { tokenAddress: Address; decision: ExecutionDecision }) => {
      this.bus.publish({
        kind: 'decision',
        entry: makeDecision({
          tokenAddress: data.tokenAddress,
          action: 'ERROR',
          reason: data.decision.kind,
        }),
      });
    });

    this.agent.on('error', (data: { stage: string; message: string; tokenAddress?: Address }) => {
      this.bus.publish({
        kind: 'error',
        stage: data.stage,
        message: data.message,
        tokenAddress: data.tokenAddress,
      });
    });

    // ---- Config changes ----
    this.config.on('change', (cfg: RuntimeConfig) => {
      this.bus.publish({ kind: 'config_changed', config: cfg });
    });

    // ---- Start monitor ----
    try {
      await this.monitor.start();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[orchestrator] monitor.start() failed', { error: msg });
      this.bus.publish({ kind: 'error', stage: 'monitor_start', message: msg });
    }
  }

  private async handleLaunch(launch: TokenLaunch): Promise<void> {
    try {
      this.stats.tokensTracked++;

      const initialMetrics: import('../fourmeme/types.js').CurveMetrics = {
        bnbRaised: 0,
        maxFundsBnb: 0,
        graduationProgress: 0,
        fillVelocity: 0,
        uniqueBuyers: 0,
        whaleConcentration: 0,
        totalBuys: 0,
        totalSells: 0,
        lastUpdatedAt: launch.launchedAt,
        lastUpdatedBlock: launch.launchBlock,
        liquidityAdded: false,
      };

      const input: ScoreInput = { launch, metrics: initialMetrics };
      const score = await scoreOnce(input, {
        scorer: this.scorer,
        cache: this.scoreCache,
      });

      this.stats.tokensScored++;

      this.bus.publish({ kind: 'score', tokenAddress: launch.tokenAddress.toLowerCase() as Address, score });
      this.bus.publish({
        kind: 'decision',
        entry: makeDecision({
          tokenAddress: launch.tokenAddress,
          tokenSymbol: launch.symbol,
          action: 'SCORED',
          graduationScore: score.graduationScore,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.bus.publish({ kind: 'error', stage: 'launch_scoring', message: msg, tokenAddress: launch.tokenAddress });
    }
  }

  private async handleGraduation(event: GraduationEvent): Promise<void> {
    const { launch } = event;

    try {
      // Look up cached score
      const score = this.scoreCache.get(launch.tokenAddress.toLowerCase() as Address)
        ?? this.scoreCache.get(launch.tokenAddress);

      if (!score) {
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'ERROR',
            reason: 'missing_score_on_graduation',
          }),
        });
        return;
      }

      const cfg = this.config.get();

      // Score gate
      if (score.graduationScore < cfg.graduationThreshold) {
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'SKIPPED_LOW_SCORE',
            graduationScore: score.graduationScore,
            reason: `score ${score.graduationScore} < threshold ${cfg.graduationThreshold}`,
          }),
        });
        return;
      }

      // Guardian gate
      const verdict = await runGuardian({
        tokenAddress: launch.tokenAddress,
        amountBnb: cfg.buyAmountBnb,
      });

      this.bus.publish({ kind: 'guardian', tokenAddress: launch.tokenAddress, verdict });
      this.bus.publish({
        kind: 'decision',
        entry: makeDecision({
          tokenAddress: launch.tokenAddress,
          tokenSymbol: launch.symbol,
          action: 'GUARDIAN_CHECKED',
          guardianScore: verdict.score,
        }),
      });

      if (!verdict.isSafeToExecute) {
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'BLOCKED_UNSAFE',
            guardianScore: verdict.score,
            reason: verdict.reason,
          }),
        });
        return;
      }

      // Autonomous mode gate
      if (!cfg.autonomousMode) {
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'BLOCKED_AUTONOMOUS_OFF',
            graduationScore: score.graduationScore,
            guardianScore: verdict.score,
          }),
        });
        return;
      }

      // Execute buy
      this.stats.buysAttempted++;
      const result = await this.agent.buy({
        tokenAddress: launch.tokenAddress,
        amountBnb: cfg.buyAmountBnb,
        slippageBps: 1500,
        deadlineSeconds: 180,
        graduationScore: score.graduationScore,
        guardian: verdict,
      });

      if (result.ok) {
        this.stats.buysSucceeded++;
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'BOUGHT',
            graduationScore: score.graduationScore,
            guardianScore: verdict.score,
            txHash: result.position.buyTxHash,
          }),
        });
      } else {
        this.stats.buysFailed++;
        const reason = JSON.stringify(result.decision).slice(0, 200);
        this.bus.publish({
          kind: 'decision',
          entry: makeDecision({
            tokenAddress: launch.tokenAddress,
            tokenSymbol: launch.symbol,
            action: 'BUY_FAILED',
            graduationScore: score.graduationScore,
            guardianScore: verdict.score,
            reason,
          }),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.bus.publish({ kind: 'error', stage: 'graduation_handler', message: msg, tokenAddress: launch.tokenAddress });
    }
  }

  async stop(): Promise<void> {
    try { await this.monitor.stop(); } catch { /* ignore */ }
    try { await this.agent.stop(); } catch { /* ignore */ }
    this.monitor.removeAllListeners();
    this.agent.removeAllListeners();
  }

  getStats(): OrchestratorStats {
    return {
      ...this.stats,
      tokensTracked: this.monitor.getTrackedTokens().length,
      positionsOpen: this.positions.countOpen(),
    };
  }
}
