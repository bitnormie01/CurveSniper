/**
 * CurveSniper — Composition root.
 *
 * Reads env, constructs all pieces, wires them, starts the server.
 * Runs on a separate port from the Guardian-only server (src/server.ts).
 *
 * Design decision: dual-entrypoint approach — src/server.ts continues
 * serving Guardian-only evaluation on its own port (3000). src/main.ts
 * serves the full CurveSniper stack including Guardian routes + new
 * CurveSniper routes on PORT (default 3001). This avoids any refactoring
 * risk to the existing server/CLI and keeps both entrypoints independent.
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { EventEmitter } from 'node:events';
import { logger } from './utils/logger.js';
import { OrchestratorEventBus } from './orchestrator/eventBus.js';
import { RuntimeConfigStore } from './orchestrator/configStore.js';
import { Orchestrator } from './orchestrator/orchestrator.js';
import type { MonitorLike } from './orchestrator/orchestrator.js';
import { DGridScorer } from './dgrid/scorer.js';
import { createDGridClient } from './dgrid/client.js';
import { InMemoryScoreCache } from './dgrid/cache.js';
import { PositionManager } from './execution/positionManager.js';
import { ExecutionAgent } from './execution/agent.js';
import type { AgentConfig } from './execution/types.js';
import type { ExecutionClients } from './execution/wallet.js';
import { createSseBroadcaster } from './server/sse.js';
import { attachCurveSniperRoutes } from './server/index.js';
import type { Address } from 'viem';
import type { TokenLaunch, CurveMetrics } from './fourmeme/types.js';

// ---------------------------------------------------------------------------
// Stub monitor for when FourMemeMonitor isn't fully implemented
// ---------------------------------------------------------------------------
class StubMonitor extends EventEmitter implements MonitorLike {
  private tokens: TokenLaunch[] = [];

  async start(): Promise<void> {
    logger.info('[curvesniper] stub monitor started (no concrete FourMemeMonitor available)');
  }

  async stop(): Promise<void> {
    this.removeAllListeners();
  }

  getTrackedTokens(): readonly TokenLaunch[] {
    return this.tokens;
  }

  getMetrics(_tokenAddress: Address): CurveMetrics | undefined {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
export async function main(): Promise<void> {
  // Validate required env
  const bscRpcUrl = process.env['BSC_RPC_URL'];
  if (!bscRpcUrl) {
    logger.error('[curvesniper] BSC_RPC_URL is required');
    process.exit(1);
  }

  // ---- autonomousMode: defaults to false unless env is literally "true" ----
  const autonomousMode = (process.env['AUTONOMOUS_MODE'] ?? '').toLowerCase() === 'true';

  const buyAmountBnb = parseFloat(process.env['BUY_AMOUNT_BNB'] ?? '0.01') || 0.01;
  const graduationThreshold = parseInt(process.env['GRADUATION_THRESHOLD'] ?? '75', 10) || 75;

  // ---- Monitor ----
  const monitor: MonitorLike = new StubMonitor();

  // ---- DGrid scorer ----
  const dgridApiKey = process.env['DGRID_API_KEY'] ?? '';
  let scorer: DGridScorer;
  try {
    const dgridClient = createDGridClient({ apiKey: dgridApiKey });
    scorer = new DGridScorer(dgridClient);
  } catch {
    // No API key → stub scorer that always produces fallback score 0.
    // scoreOnce will cache the fallback result per token.
    logger.info('[curvesniper] DGRID_API_KEY absent — scorer will produce fallback scores');
    const stubClient = { client: {} as import('openai').default, model: 'stub', timeoutMs: 1000 };
    scorer = new DGridScorer(stubClient);
  }
  const scoreCache = new InMemoryScoreCache();

  // ---- Execution clients ----
  let executionClients: ExecutionClients;
  const pk = process.env['EXECUTOR_PRIVATE_KEY'];
  const hasPk = pk && pk.startsWith('0x') && pk.length === 66;

  if (hasPk) {
    // Dynamically import to avoid crashing at module level if key is absent
    const { createExecutionClients } = await import('./execution/wallet.js');
    executionClients = createExecutionClients();
  } else {
    // Stub clients — agent will never transact
    const stubClient = {} as ExecutionClients;
    stubClient.account = '0x0000000000000000000000000000000000000000' as Address;
    executionClients = stubClient;
  }

  // Force autonomous off if no private key
  const effectiveAutonomous = hasPk ? autonomousMode : false;

  // ---- Position manager ----
  const maxPositions = parseInt(process.env['MAX_OPEN_POSITIONS'] ?? '5', 10) || 5;
  const positions = new PositionManager(maxPositions);

  // ---- Agent config ----
  const agentConfig: AgentConfig = {
    autonomousMode: effectiveAutonomous,
    graduationThreshold,
    takeProfitMultiple: parseFloat(process.env['TAKE_PROFIT_MULTIPLE'] ?? '2.0') || 2.0,
    stopLossFraction: parseFloat(process.env['STOP_LOSS_FRACTION'] ?? '0.3') || 0.3,
    pollIntervalMs: parseInt(process.env['POLL_INTERVAL_MS'] ?? '30000', 10) || 30000,
    defaultBuyAmountBnb: buyAmountBnb,
    defaultSlippageBps: parseInt(process.env['SLIPPAGE_BPS'] ?? '1500', 10) || 1500,
    defaultDeadlineSeconds: parseInt(process.env['DEADLINE_SECONDS'] ?? '180', 10) || 180,
    maxPositionsOpen: maxPositions,
  };

  const agent = new ExecutionAgent({
    clients: executionClients,
    positions,
    config: agentConfig,
  });

  // ---- Event bus + config store ----
  const bus = new OrchestratorEventBus();
  const configStore = new RuntimeConfigStore({
    autonomousMode: effectiveAutonomous,
    buyAmountBnb,
    graduationThreshold,
  });

  // Propagate config changes to agent
  configStore.on('change', (cfg) => {
    agent.updateConfig({
      autonomousMode: cfg.autonomousMode,
      defaultBuyAmountBnb: cfg.buyAmountBnb,
      graduationThreshold: cfg.graduationThreshold,
    });
  });

  // ---- Orchestrator ----
  const orchestrator = new Orchestrator({
    monitor,
    scorer,
    scoreCache,
    agent,
    positions,
    bus,
    config: configStore,
  });

  // ---- SSE broadcaster ----
  const broadcaster = createSseBroadcaster(bus);

  // ---- Express app ----
  const app = express();
  app.use(cors());
  app.use(express.json());

  const startedAt = Date.now();

  attachCurveSniperRoutes(app, {
    orchestrator,
    bus,
    config: configStore,
    monitor,
    positions,
    broadcaster,
    startedAt,
  });

  // ---- Start orchestrator ----
  await orchestrator.start();
  logger.info('[curvesniper] monitor started');

  // ---- Listen ----
  const port = parseInt(process.env['PORT'] ?? '3001', 10) || 3001;
  const server = app.listen(port, '0.0.0.0', () => {
    logger.info(`[curvesniper] listening on 0.0.0.0:${port}`);
  });

  // ---- Graceful shutdown ----
  const shutdown = async () => {
    logger.info('[curvesniper] shutting down...');
    const timeout = setTimeout(() => {
      logger.error('[curvesniper] shutdown timeout, forcing exit');
      process.exit(1);
    }, 5000);

    try {
      await orchestrator.stop();
      server.close();
    } catch {
      // ignore
    }

    clearTimeout(timeout);
    process.exit(0);
  };

  process.on('SIGINT', () => { void shutdown(); });
  process.on('SIGTERM', () => { void shutdown(); });
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  // Use logger for consistency
  try {
    logger.error('[curvesniper] fatal', { error: msg });
  } catch {
    // fallback if logger isn't available
  }
  process.exit(1);
});
