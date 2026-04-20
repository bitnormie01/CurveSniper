import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { Orchestrator } from '../orchestrator.js';
import type { MonitorLike } from '../orchestrator.js';
import { OrchestratorEventBus } from '../eventBus.js';
import { RuntimeConfigStore } from '../configStore.js';
import { PositionManager } from '../../execution/positionManager.js';
import { ExecutionAgent } from '../../execution/agent.js';
import type { AgentConfig, Position, ExecutionResult } from '../../execution/types.js';
import type { DGridScorer } from '../../dgrid/scorer.js';
import type { ScoreCache, GraduationScore, ScoreInput } from '../../dgrid/types.js';
import type { TokenLaunch, CurveMetrics, GraduationEvent, MonitorError } from '../../fourmeme/types.js';
import type { StreamEvent } from '../types.js';
import type { Address, Hash } from 'viem';

// Mock guardian
vi.mock('../guardian.js', () => ({
  runGuardian: vi.fn(),
}));

import { runGuardian } from '../guardian.js';

const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const TX_HASH: Hash = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function makeLaunch(overrides: Partial<TokenLaunch> = {}): TokenLaunch {
  return {
    tokenAddress: MEME,
    creator: '0xCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC' as Address,
    name: 'Meme Token',
    symbol: 'MEME',
    totalSupply: 1000n,
    launchFee: 0n,
    launchedAt: Date.now(),
    launchBlock: 100n,
    launchTxHash: TX_HASH,
    requestId: 1n,
    ...overrides,
  };
}

function makeGraduation(launch: TokenLaunch): GraduationEvent {
  return {
    type: 'graduation',
    launch,
    metrics: {
      bnbRaised: 100,
      maxFundsBnb: 24,
      graduationProgress: 1,
      fillVelocity: 5,
      uniqueBuyers: 20,
      whaleConcentration: 0.1,
      totalBuys: 50,
      totalSells: 5,
      lastUpdatedAt: Date.now(),
      lastUpdatedBlock: 200n,
      liquidityAdded: true,
    },
    graduatedAt: Date.now(),
    trigger: 'liquidity_added',
  };
}

// Mock monitor
class MockMonitor extends EventEmitter implements MonitorLike {
  private tokens: TokenLaunch[] = [];
  async start(): Promise<void> {}
  async stop(): Promise<void> { this.removeAllListeners(); }
  getTrackedTokens(): readonly TokenLaunch[] { return this.tokens; }
  getMetrics(_addr: Address): CurveMetrics | undefined { return undefined; }
}

// Mock scorer
function makeMockScorer(score: number = 85): DGridScorer {
  return {
    score: vi.fn().mockResolvedValue({
      tokenAddress: MEME,
      graduationScore: score,
      confidence: 'high' as const,
      reasoning: 'test',
      redFlags: [],
      scoredAt: Date.now(),
      modelUsed: 'test',
      source: 'dgrid' as const,
    } satisfies GraduationScore),
  } as unknown as DGridScorer;
}

// Mock cache
function makeMockCache(): ScoreCache & { storage: Map<string, GraduationScore> } {
  const storage = new Map<string, GraduationScore>();
  return {
    storage,
    has: (addr: Address) => storage.has(addr.toLowerCase()),
    get: (addr: Address) => storage.get(addr.toLowerCase()),
    set: (addr: Address, score: GraduationScore) => { storage.set(addr.toLowerCase(), score); },
    clear: () => storage.clear(),
    size: () => storage.size,
  };
}

function makeAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return {
    autonomousMode: true,
    graduationThreshold: 75,
    takeProfitMultiple: 2.0,
    stopLossFraction: 0.3,
    pollIntervalMs: 30000,
    defaultBuyAmountBnb: 0.01,
    defaultSlippageBps: 1500,
    defaultDeadlineSeconds: 180,
    maxPositionsOpen: 5,
    ...overrides,
  };
}

// We'll spy on agent.buy instead of real execution
function makeMockAgent(config: AgentConfig): ExecutionAgent {
  const agent = new ExecutionAgent({
    clients: {
      publicClient: {} as import('viem').PublicClient,
      walletClient: {} as import('viem').WalletClient,
      account: '0x1234567890123456789012345678901234567890' as Address,
    },
    positions: new PositionManager(),
    config,
  });
  return agent;
}

describe('Orchestrator', () => {
  let monitor: MockMonitor;
  let bus: OrchestratorEventBus;
  let configStore: RuntimeConfigStore;
  let positions: PositionManager;

  beforeEach(() => {
    vi.useFakeTimers();
    monitor = new MockMonitor();
    bus = new OrchestratorEventBus();
    positions = new PositionManager();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Launch flow: emitting launch triggers scorer.score once, publishes SCORED decision', async () => {
    const scorer = makeMockScorer(85);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    configStore = new RuntimeConfigStore({ autonomousMode: false, buyAmountBnb: 0.01, graduationThreshold: 75 });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const launch = makeLaunch();
    monitor.emit('launch', launch);

    // Let async handler complete
    await vi.advanceTimersByTimeAsync(10);

    expect(scorer.score).toHaveBeenCalledOnce();
    const decisions = events.filter((e) => e.kind === 'decision');
    expect(decisions.length).toBeGreaterThanOrEqual(1);
    const scoredDecision = decisions.find((e) => e.kind === 'decision' && e.entry.action === 'SCORED');
    expect(scoredDecision).toBeDefined();

    await orch.stop();
  });

  it('Graduation flow, low score: publishes SKIPPED_LOW_SCORE, agent.buy NOT called', async () => {
    const scorer = makeMockScorer(40);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    const buySpy = vi.spyOn(agent, 'buy');
    configStore = new RuntimeConfigStore({ autonomousMode: true, buyAmountBnb: 0.01, graduationThreshold: 75 });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    // First emit launch to cache score
    const launch = makeLaunch();
    monitor.emit('launch', launch);
    await vi.advanceTimersByTimeAsync(10);

    // Then emit graduation
    monitor.emit('graduation', makeGraduation(launch));
    await vi.advanceTimersByTimeAsync(10);

    const skipped = events.find((e) => e.kind === 'decision' && e.entry.action === 'SKIPPED_LOW_SCORE');
    expect(skipped).toBeDefined();
    expect(buySpy).not.toHaveBeenCalled();

    await orch.stop();
  });

  it('Graduation flow, guardian blocks: publishes BLOCKED_UNSAFE, agent.buy not called', async () => {
    const scorer = makeMockScorer(90);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    const buySpy = vi.spyOn(agent, 'buy');
    configStore = new RuntimeConfigStore({ autonomousMode: true, buyAmountBnb: 0.01, graduationThreshold: 75 });

    vi.mocked(runGuardian).mockResolvedValue({
      isSafeToExecute: false,
      score: 20,
      reason: 'honeypot',
    });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const launch = makeLaunch();
    monitor.emit('launch', launch);
    await vi.advanceTimersByTimeAsync(10);

    monitor.emit('graduation', makeGraduation(launch));
    await vi.advanceTimersByTimeAsync(10);

    const blocked = events.find((e) => e.kind === 'decision' && e.entry.action === 'BLOCKED_UNSAFE');
    expect(blocked).toBeDefined();
    expect(buySpy).not.toHaveBeenCalled();

    await orch.stop();
  });

  it('Graduation flow, autonomous off: publishes BLOCKED_AUTONOMOUS_OFF, agent.buy not called', async () => {
    const scorer = makeMockScorer(90);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig({ autonomousMode: false }));
    const buySpy = vi.spyOn(agent, 'buy');
    configStore = new RuntimeConfigStore({ autonomousMode: false, buyAmountBnb: 0.01, graduationThreshold: 75 });

    vi.mocked(runGuardian).mockResolvedValue({
      isSafeToExecute: true,
      score: 90,
    });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const launch = makeLaunch();
    monitor.emit('launch', launch);
    await vi.advanceTimersByTimeAsync(10);

    monitor.emit('graduation', makeGraduation(launch));
    await vi.advanceTimersByTimeAsync(10);

    const blocked = events.find((e) => e.kind === 'decision' && e.entry.action === 'BLOCKED_AUTONOMOUS_OFF');
    expect(blocked).toBeDefined();
    expect(buySpy).not.toHaveBeenCalled();

    await orch.stop();
  });

  it('Graduation flow, happy path: agent.buy IS called, publishes BOUGHT', async () => {
    const scorer = makeMockScorer(90);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    const mockPosition: Position = {
      tokenAddress: MEME,
      poolAddress: '0xPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP' as Address,
      feeTier: 2500,
      entryPriceBnb: 0.001,
      amountTokens: 10000000000000000000n,
      takeProfitBnb: 0.002,
      stopLossBnb: 0.0007,
      openedAt: Date.now(),
      buyTxHash: TX_HASH,
      status: 'open',
    };

    const buySpy = vi.spyOn(agent, 'buy').mockResolvedValue({
      ok: true,
      position: mockPosition,
    });

    configStore = new RuntimeConfigStore({ autonomousMode: true, buyAmountBnb: 0.01, graduationThreshold: 75 });

    vi.mocked(runGuardian).mockResolvedValue({
      isSafeToExecute: true,
      score: 90,
    });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const launch = makeLaunch();
    monitor.emit('launch', launch);
    await vi.advanceTimersByTimeAsync(10);

    monitor.emit('graduation', makeGraduation(launch));
    await vi.advanceTimersByTimeAsync(10);

    expect(buySpy).toHaveBeenCalledOnce();
    const bought = events.find((e) => e.kind === 'decision' && e.entry.action === 'BOUGHT');
    expect(bought).toBeDefined();

    await orch.stop();
  });

  it('Buy fails: publishes BUY_FAILED, counter incremented', async () => {
    const scorer = makeMockScorer(90);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    vi.spyOn(agent, 'buy').mockResolvedValue({
      ok: false,
      decision: { kind: 'blocked_no_pool' },
    });

    configStore = new RuntimeConfigStore({ autonomousMode: true, buyAmountBnb: 0.01, graduationThreshold: 75 });

    vi.mocked(runGuardian).mockResolvedValue({
      isSafeToExecute: true,
      score: 90,
    });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const launch = makeLaunch();
    monitor.emit('launch', launch);
    await vi.advanceTimersByTimeAsync(10);

    monitor.emit('graduation', makeGraduation(launch));
    await vi.advanceTimersByTimeAsync(10);

    const failed = events.find((e) => e.kind === 'decision' && e.entry.action === 'BUY_FAILED');
    expect(failed).toBeDefined();
    expect(orch.getStats().buysFailed).toBe(1);

    await orch.stop();
  });

  it('Position close forwarding: closed_tp publishes POSITION_CLOSED_TP decision', async () => {
    const scorer = makeMockScorer(85);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    configStore = new RuntimeConfigStore({ autonomousMode: false, buyAmountBnb: 0.01, graduationThreshold: 75 });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const closedPosition: Position = {
      tokenAddress: MEME,
      poolAddress: '0xPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP' as Address,
      feeTier: 2500,
      entryPriceBnb: 0.001,
      amountTokens: 10n,
      takeProfitBnb: 0.002,
      stopLossBnb: 0.0007,
      openedAt: Date.now(),
      buyTxHash: TX_HASH,
      sellTxHash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as Hash,
      status: 'closed_tp',
      closedAt: Date.now(),
    };

    agent.emit('position_closed', closedPosition);
    await vi.advanceTimersByTimeAsync(10);

    const tpDecision = events.find((e) => e.kind === 'decision' && e.entry.action === 'POSITION_CLOSED_TP');
    expect(tpDecision).toBeDefined();

    await orch.stop();
  });

  it('Monitor error forwarding: publishes error on bus with stage "monitor"', async () => {
    const scorer = makeMockScorer(85);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    configStore = new RuntimeConfigStore({ autonomousMode: false, buyAmountBnb: 0.01, graduationThreshold: 75 });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    await orch.start();

    const error: MonitorError = {
      type: 'monitor_error',
      stage: 'factory_watch',
      message: 'connection lost',
    };
    monitor.emit('error', error);

    const errorEvent = events.find((e) => e.kind === 'error' && e.stage === 'monitor');
    expect(errorEvent).toBeDefined();

    await orch.stop();
  });

  it('getStats() reflects counters', async () => {
    const scorer = makeMockScorer(85);
    const cache = makeMockCache();
    const agent = makeMockAgent(makeAgentConfig());
    configStore = new RuntimeConfigStore({ autonomousMode: false, buyAmountBnb: 0.01, graduationThreshold: 75 });

    const orch = new Orchestrator({ monitor, scorer, scoreCache: cache, agent, positions, bus, config: configStore });
    await orch.start();

    const stats = orch.getStats();
    expect(stats.startedAt).toBeGreaterThan(0);
    expect(stats.tokensScored).toBe(0);
    expect(stats.positionsOpen).toBe(0);

    await orch.stop();
  });
});
