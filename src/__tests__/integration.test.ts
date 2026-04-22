import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { EventEmitter } from 'node:events';

// --- System under test ---
import { OrchestratorEventBus } from '../orchestrator/eventBus.js';
import { RuntimeConfigStore } from '../orchestrator/configStore.js';
import { Orchestrator } from '../orchestrator/orchestrator.js';
import { createSseBroadcaster } from '../server/sse.js';
import { createCurveSniperRouter } from '../server/routes.js';
import { PositionManager } from '../execution/positionManager.js';
import { InMemoryScoreCache } from '../dgrid/cache.js';

// --- Types ---
import type { Address, Hash } from 'viem';
import type { TokenLaunch, CurveMetrics } from '../fourmeme/types.js';
import type { GraduationScore } from '../dgrid/types.js';
import type { GuardianVerdict, Position } from '../execution/types.js';
import type { MonitorLike } from '../orchestrator/orchestrator.js';
import type { DGridScorer } from '../dgrid/scorer.js';
import type { ExecutionAgent } from '../execution/agent.js';

// Mock the guardian module before importing orchestrator code that uses it.
vi.mock('../orchestrator/guardian.js', () => ({
  runGuardian: vi.fn(),
}));
import { runGuardian } from '../orchestrator/guardian.js';
const runGuardianMock = runGuardian as unknown as ReturnType<typeof vi.fn>;

// --- Fakes ---
class FakeMonitor extends EventEmitter {
  started = false;
  stopped = false;
  tracked: TokenLaunch[] = [];
  metricsByAddr = new Map<Address, CurveMetrics>();
  async start() { this.started = true; }
  async stop()  { this.stopped = true; }
  getTrackedTokens() { return this.tracked; }
  getMetrics(a: Address) { return this.metricsByAddr.get(a); }
}

class FakeScorer {
  score = vi.fn<(args: { launch: TokenLaunch; metrics: CurveMetrics }) => Promise<GraduationScore>>();
}

class FakeAgent extends EventEmitter {
  buy = vi.fn<(arg: unknown) => Promise<{ ok: true; position: Position } | { ok: false; decision: { kind: string; reason?: string } }>>();
  stop = vi.fn(async () => {});
  updateConfig = vi.fn<(patch: Partial<{ autonomousMode: boolean; defaultBuyAmountBnb: number }>) => void>();
  getOpenPositions(): readonly Position[] { return []; }
}

function makeLaunch(addr: string, launchedAt = 1_700_000_000_000): TokenLaunch {
  return {
    tokenAddress: addr as Address,
    creator: '0xdddd0000000000000000000000000000000000dd' as Address,
    name: 'Test Token',
    symbol: 'TST',
    totalSupply: 1000n,
    launchFee: 0n,
    launchedAt,
    launchBlock: 100n,
    launchTxHash: '0xabc' as Hash,
    requestId: 1n,
  };
}

function makeMetrics(bnbRaised: number): CurveMetrics {
  return {
    bnbRaised,
    fillVelocity: bnbRaised / 5,
    uniqueBuyers: 10,
    whaleConcentration: 0.2,
    totalBuys: 20,
    totalSells: 2,
    lastUpdatedAt: 1_700_000_300_000,
    lastUpdatedBlock: 200n,
    maxFundsBnb: 24,
    graduationProgress: bnbRaised / 24,
    liquidityAdded: bnbRaised >= 24,
  };
}

function makeScore(addr: string, graduationScore: number): GraduationScore {
  return {
    tokenAddress: addr as Address,
    graduationScore,
    confidence: 'high',
    reasoning: 'strong fill velocity, healthy distribution',
    redFlags: [],
    scoredAt: Date.now(),
    modelUsed: 'openai/gpt-4o',
    source: 'dgrid',
  };
}

function makePosition(addr: string): Position {
  return {
    tokenAddress: addr as Address,
    poolAddress: '0xpool00000000000000000000000000000000pool' as Address,
    feeTier: 2500,
    entryPriceBnb: 0.00001,
    amountTokens: 1_000_000n * 10n ** 18n,
    takeProfitBnb: 0.00002,
    stopLossBnb: 0.000007,
    openedAt: Date.now(),
    buyTxHash: '0xbuy' as Hash,
    status: 'open',
  };
}

// --- Harness ---
interface Harness {
  app: express.Express;
  bus: OrchestratorEventBus;
  config: RuntimeConfigStore;
  monitor: FakeMonitor;
  scorer: FakeScorer;
  cache: InMemoryScoreCache;
  agent: FakeAgent;
  positions: PositionManager;
  orchestrator: Orchestrator;
  startedAt: number;
}

async function boot(): Promise<Harness> {
  const bus = new OrchestratorEventBus();
  const config = new RuntimeConfigStore({
    autonomousMode: true,
    buyAmountBnb: 0.01,
    graduationThreshold: 75,
  });
  const monitor = new FakeMonitor();
  const scorer = new FakeScorer();
  const cache = new InMemoryScoreCache();
  const agent = new FakeAgent();
  const positions = new PositionManager(5);

  const orchestrator = new Orchestrator({
    monitor: monitor as unknown as MonitorLike,
    scorer: scorer as unknown as DGridScorer,
    scoreCache: cache,
    agent: agent as unknown as ExecutionAgent,
    positions,
    bus,
    config,
  });
  await orchestrator.start();

  const startedAt = Date.now();
  const broadcaster = createSseBroadcaster(bus);

  const app = express();
  app.use(express.json());
  app.use('/', createCurveSniperRouter({
    orchestrator, bus, config, monitor: monitor as never, positions, broadcaster, scoreCache: cache, startedAt,
  }));

  return { app, bus, config, monitor, scorer, cache, agent, positions, orchestrator, startedAt };
}

describe('integration: monitor → dgrid → guardian → agent → SSE', () => {
  let h: Harness;

  beforeEach(async () => {
    runGuardianMock.mockReset();
    h = await boot();
  });

  afterEach(async () => {
    await h.orchestrator.stop();
  });

  it('happy path: launch → score → graduation → guardian safe → buy → decision log + SSE', async () => {
    const addr = '0x1111111111111111111111111111111111111111';
    const launch = makeLaunch(addr);
    h.scorer.score.mockResolvedValueOnce(makeScore(addr, 88));
    runGuardianMock.mockResolvedValueOnce({ isSafeToExecute: true, score: 85 } satisfies GuardianVerdict);
    h.agent.buy.mockResolvedValueOnce({ ok: true, position: makePosition(addr) });

    // Launch
    h.monitor.emit('launch', launch);
    await vi.waitFor(() => expect(h.scorer.score).toHaveBeenCalledTimes(1));

    // Graduation
    h.monitor.emit('graduation', { type: 'graduation', launch, metrics: makeMetrics(18.1), graduatedAt: Date.now() });
    await vi.waitFor(() => expect(h.agent.buy).toHaveBeenCalledTimes(1));

    // Decision log
    const res = await request(h.app).get('/api/decisions?limit=20');
    expect(res.status).toBe(200);
    const actions = (res.body as { decisions: { action: string }[] }).decisions.map((d) => d.action);
    expect(actions).toContain('SCORED');
    expect(actions).toContain('GUARDIAN_CHECKED');
    expect(actions).toContain('BOUGHT');
    // Forbidden actions for this path
    expect(actions).not.toContain('BLOCKED_UNSAFE');
    expect(actions).not.toContain('SKIPPED_LOW_SCORE');
    expect(actions).not.toContain('BLOCKED_AUTONOMOUS_OFF');
  });

  it('blocks when graduation score is below threshold (no guardian call, no buy)', async () => {
    const addr = '0x2222222222222222222222222222222222222222';
    const launch = makeLaunch(addr);
    h.scorer.score.mockResolvedValueOnce(makeScore(addr, 40));

    h.monitor.emit('launch', launch);
    await vi.waitFor(() => expect(h.scorer.score).toHaveBeenCalled());

    h.monitor.emit('graduation', { type: 'graduation', launch, metrics: makeMetrics(18.0), graduatedAt: Date.now() });

    // Give the async handler a tick to publish its decision.
    await vi.waitFor(async () => {
      const res = await request(h.app).get('/api/decisions?limit=20');
      const actions = (res.body as { decisions: { action: string }[] }).decisions.map((d) => d.action);
      expect(actions).toContain('SKIPPED_LOW_SCORE');
    });

    expect(runGuardianMock).not.toHaveBeenCalled();
    expect(h.agent.buy).not.toHaveBeenCalled();
  });

  it('blocks when guardian returns unsafe (no buy)', async () => {
    const addr = '0x3333333333333333333333333333333333333333';
    const launch = makeLaunch(addr);
    h.scorer.score.mockResolvedValueOnce(makeScore(addr, 90));
    runGuardianMock.mockResolvedValueOnce({ isSafeToExecute: false, score: 10, reason: 'honeypot' });

    h.monitor.emit('launch', launch);
    await vi.waitFor(() => expect(h.scorer.score).toHaveBeenCalled());

    h.monitor.emit('graduation', { type: 'graduation', launch, metrics: makeMetrics(18.2), graduatedAt: Date.now() });

    await vi.waitFor(async () => {
      const res = await request(h.app).get('/api/decisions?limit=20');
      const actions = (res.body as { decisions: { action: string }[] }).decisions.map((d) => d.action);
      expect(actions).toContain('GUARDIAN_CHECKED');
      expect(actions).toContain('BLOCKED_UNSAFE');
    });

    expect(h.agent.buy).not.toHaveBeenCalled();
  });

  it('blocks when autonomous mode is off (short-circuits before agent)', async () => {
    h.config.update({ autonomousMode: false });

    const addr = '0x4444444444444444444444444444444444444444';
    const launch = makeLaunch(addr);
    h.scorer.score.mockResolvedValueOnce(makeScore(addr, 95));
    runGuardianMock.mockResolvedValueOnce({ isSafeToExecute: true, score: 80 });

    h.monitor.emit('launch', launch);
    await vi.waitFor(() => expect(h.scorer.score).toHaveBeenCalled());

    h.monitor.emit('graduation', { type: 'graduation', launch, metrics: makeMetrics(18.5), graduatedAt: Date.now() });

    await vi.waitFor(async () => {
      const res = await request(h.app).get('/api/decisions?limit=20');
      const actions = (res.body as { decisions: { action: string }[] }).decisions.map((d) => d.action);
      expect(actions).toContain('BLOCKED_AUTONOMOUS_OFF');
    });

    expect(h.agent.buy).not.toHaveBeenCalled();
  });

  it('POST /api/config toggles autonomous mode and emits config_changed to SSE', async () => {
    const events: unknown[] = [];
    h.bus.on('event', (e) => events.push(e));

    const res = await request(h.app)
      .post('/api/config')
      .send({ autonomousMode: false })
      .set('Content-Type', 'application/json');

    expect(res.status).toBe(200);
    expect((res.body as { autonomousMode: boolean }).autonomousMode).toBe(false);

    const kinds = events.map((e) => (e as { kind: string }).kind);
    expect(kinds).toContain('config_changed');
  });

  it('rejects invalid POST /api/config with 400', async () => {
    const res = await request(h.app)
      .post('/api/config')
      .send({ buyAmountBnb: -0.5 })
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(400);
  });

  it('GET /api/health returns stats with counters', async () => {
    const res = await request(h.app).get('/api/health');
    expect(res.status).toBe(200);
    const body = res.body as { ok: boolean; uptimeMs: number; stats: { startedAt: number } };
    expect(body.ok).toBe(true);
    expect(body.uptimeMs).toBeGreaterThanOrEqual(0);
    expect(Math.abs(body.stats.startedAt - h.startedAt)).toBeLessThan(100);
  });

  it('position_closed is forwarded to the decision log with the correct action', async () => {
    const addr = '0x5555555555555555555555555555555555555555';
    const closed: Position = { ...makePosition(addr), status: 'closed_tp', sellTxHash: '0xsell' as Hash, closedAt: Date.now() };
    h.agent.emit('position_closed', closed);

    await vi.waitFor(async () => {
      const res = await request(h.app).get('/api/decisions?limit=20');
      const actions = (res.body as { decisions: { action: string; txHash?: string }[] }).decisions;
      const hit = actions.find((d) => d.action === 'POSITION_CLOSED_TP');
      expect(hit).toBeDefined();
      expect(hit?.txHash).toBe('0xsell');
    });
  });
});
