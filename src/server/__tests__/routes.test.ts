import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import http from 'node:http';
import { createCurveSniperRouter } from '../routes.js';
import type { RouteDeps } from '../routes.js';
import { OrchestratorEventBus } from '../../orchestrator/eventBus.js';
import { RuntimeConfigStore } from '../../orchestrator/configStore.js';
import { PositionManager } from '../../execution/positionManager.js';
import { Orchestrator } from '../../orchestrator/orchestrator.js';
import type { MonitorLike } from '../../orchestrator/orchestrator.js';
import type { StreamEvent } from '../../orchestrator/types.js';
import { createSseBroadcaster } from '../sse.js';
import { makeDecision } from '../../orchestrator/decisionLog.js';
import type { Position } from '../../execution/types.js';
import type { Address, Hash } from 'viem';
import { EventEmitter } from 'node:events';

const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const TX_HASH: Hash = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

// Lightweight HTTP client helper (avoids supertest dependency)
function request(server: http.Server, method: string, path: string, body?: unknown): Promise<{
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}> {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') return reject(new Error('no address'));

    const options: http.RequestOptions = {
      hostname: '127.0.0.1',
      port: addr.port,
      path,
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }));
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function makeTestDeps(): RouteDeps {
  const bus = new OrchestratorEventBus();
  const configStore = new RuntimeConfigStore({
    autonomousMode: false,
    buyAmountBnb: 0.01,
    graduationThreshold: 75,
  });
  const positions = new PositionManager();
  const monitor: MonitorLike = new (class extends EventEmitter implements MonitorLike {
    async start() {}
    async stop() {}
    getTrackedTokens() { return []; }
    getMetrics() { return undefined; }
  })();

  // Stub orchestrator with minimal getStats
  const orchestrator = {
    getStats: () => ({
      tokensTracked: 3,
      tokensScored: 2,
      tokensGraduated: 1,
      buysAttempted: 1,
      buysSucceeded: 1,
      buysFailed: 0,
      positionsOpen: 0,
      startedAt: Date.now() - 5000,
    }),
  } as unknown as Orchestrator;

  const broadcaster = createSseBroadcaster(bus);

  return {
    orchestrator,
    bus,
    config: configStore,
    monitor,
    positions,
    broadcaster,
    scoreCache: new Map() as unknown as import('../../dgrid/types.js').ScoreCache,
    startedAt: Date.now() - 5000,
  };
}

function createTestServer(deps: RouteDeps): http.Server {
  const app = express();
  app.use(express.json());
  app.use('/', createCurveSniperRouter(deps));
  return app.listen(0); // random port
}

describe('Routes', () => {
  let deps: RouteDeps;
  let server: http.Server;

  beforeEach(() => {
    deps = makeTestDeps();
    server = createTestServer(deps);
  });

  afterEach(() => {
    server.close();
  });

  it('GET /api/health returns 200 with { ok: true, uptimeMs, stats }', async () => {
    const res = await request(server, 'GET', '/api/health');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(typeof body.uptimeMs).toBe('number');
    expect(body.stats.tokensTracked).toBe(3);
  });

  it('GET /api/curves returns a list', async () => {
    const res = await request(server, 'GET', '/api/curves');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(Array.isArray(body.curves)).toBe(true);
  });

  it('GET /api/positions?status=open filters to open positions', async () => {
    // Add a closed and an open position
    const openPos: Position = {
      tokenAddress: MEME,
      poolAddress: '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' as Address,
      feeTier: 2500,
      entryPriceBnb: 0.001,
      amountTokens: 100n,
      takeProfitBnb: 0.002,
      stopLossBnb: 0.0007,
      openedAt: Date.now(),
      buyTxHash: TX_HASH,
      status: 'open',
    };
    const closedPos: Position = {
      ...openPos,
      tokenAddress: '0xDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD' as Address,
      status: 'closed_tp',
      closedAt: Date.now(),
    };
    deps.positions.open(openPos);
    deps.positions.open(closedPos);
    deps.positions.close(closedPos.tokenAddress, { status: 'closed_tp', closedAt: Date.now() });

    const res = await request(server, 'GET', '/api/positions?status=open');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.positions).toHaveLength(1);
    expect(body.positions[0].status).toBe('open');
  });

  it('GET /api/decisions?limit=10 returns the last 10 from a pre-populated bus', async () => {
    // Pre-populate
    for (let i = 0; i < 15; i++) {
      deps.bus.publish({
        kind: 'decision',
        entry: makeDecision({ tokenAddress: MEME, action: 'SCORED', reason: `e-${i}` }),
      });
    }

    const res = await request(server, 'GET', '/api/decisions?limit=10');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.decisions).toHaveLength(10);
  });

  it('POST /api/config with { autonomousMode: true } returns 200 and the new config', async () => {
    const received: unknown[] = [];
    deps.config.on('change', (cfg) => received.push(cfg));

    const res = await request(server, 'POST', '/api/config', { autonomousMode: true });
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.autonomousMode).toBe(true);

    // ConfigStore should have emitted 'change' with the new config
    expect(received).toHaveLength(1);
  });

  it('POST /api/config with { buyAmountBnb: -1 } returns 400', async () => {
    const res = await request(server, 'POST', '/api/config', { buyAmountBnb: -1 });
    expect(res.status).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.error).toBeDefined();
  });

  it('JSON serialization: bigint position amountTokens serialized as string', async () => {
    const pos: Position = {
      tokenAddress: MEME,
      poolAddress: '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' as Address,
      feeTier: 2500,
      entryPriceBnb: 0.001,
      amountTokens: 12345678901234567890n,
      takeProfitBnb: 0.002,
      stopLossBnb: 0.0007,
      openedAt: Date.now(),
      buyTxHash: TX_HASH,
      status: 'open',
    };
    deps.positions.open(pos);

    const res = await request(server, 'GET', '/api/positions');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.positions[0].amountTokens).toBe('12345678901234567890');
  });

  it('GET /api/stream responds with text/event-stream', async () => {
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('no addr');

    const result = await new Promise<{ contentType: string; data: string }>((resolve) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: addr.port,
        path: '/api/stream',
        method: 'GET',
      }, (res) => {
        const contentType = res.headers['content-type'] ?? '';
        let data = '';
        res.on('data', (chunk: Buffer) => {
          data += chunk.toString();
          // After getting initial data + one event, close
          if (data.includes('event: decision')) {
            res.destroy();
            resolve({ contentType, data });
          }
        });

        // Publish a decision event shortly after connecting
        setTimeout(() => {
          deps.bus.publish({
            kind: 'decision',
            entry: makeDecision({ tokenAddress: MEME, action: 'SCORED' }),
          });
        }, 50);
      });

      req.end();
    });

    expect(result.contentType).toContain('text/event-stream');
    expect(result.data).toContain(': connected');
    expect(result.data).toContain('event: decision');
    expect(result.data).toContain('data: ');
  });
});
