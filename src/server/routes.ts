import { Router } from 'express';
import type { Request, Response } from 'express';
import type { Orchestrator } from '../orchestrator/orchestrator.js';
import type { OrchestratorEventBus } from '../orchestrator/eventBus.js';
import type { RuntimeConfigStore } from '../orchestrator/configStore.js';
import type { ScoreCache } from '../dgrid/types.js';
import type { MonitorLike } from '../orchestrator/orchestrator.js';
import type { PositionManager } from '../execution/positionManager.js';
import type { SseBroadcaster } from './sse.js';

export interface RouteDeps {
  orchestrator: Orchestrator;
  bus: OrchestratorEventBus;
  config: RuntimeConfigStore;
  monitor: MonitorLike;
  positions: PositionManager;
  broadcaster: SseBroadcaster;
  scoreCache: ScoreCache;
  startedAt: number;
}

/**
 * JSON replacer that converts bigint to string.
 */
function bigintReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

/**
 * Send JSON with bigint safety.
 */
function sendJson(res: Response, statusCode: number, body: unknown): void {
  res.status(statusCode).type('application/json').send(
    JSON.stringify(body, bigintReplacer),
  );
}

export function createCurveSniperRouter(deps: RouteDeps): Router {
  const router = Router();

  // GET /api/health
  router.get('/api/health', (_req: Request, res: Response) => {
    try {
      const stats = deps.orchestrator.getStats();
      sendJson(res, 200, {
        ok: true,
        uptimeMs: Date.now() - deps.startedAt,
        stats,
      });
    } catch {
      sendJson(res, 500, { error: 'internal' });
    }
  });

  // GET /api/curves
  router.get('/api/curves', (_req: Request, res: Response) => {
    try {
      const tokens = deps.monitor.getTrackedTokens();
      const curves = tokens
        .map((launch) => {
          const metrics = deps.monitor.getMetrics(launch.tokenAddress);
          if (!metrics) return null;
          const score = deps.scoreCache.get(launch.tokenAddress.toLowerCase() as import('viem').Address);
          return { launch, metrics, score };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null);

      sendJson(res, 200, { curves });
    } catch {
      sendJson(res, 500, { error: 'internal' });
    }
  });

  // GET /api/positions
  router.get('/api/positions', (req: Request, res: Response) => {
    try {
      const status = (req.query['status'] as string) || 'all';
      const positions = status === 'open'
        ? deps.positions.listOpen()
        : deps.positions.listAll();
      sendJson(res, 200, { positions });
    } catch {
      sendJson(res, 500, { error: 'internal' });
    }
  });

  // GET /api/decisions
  router.get('/api/decisions', (req: Request, res: Response) => {
    try {
      const limitStr = req.query['limit'] as string | undefined;
      let limit = limitStr ? parseInt(limitStr, 10) : 50;
      if (!Number.isFinite(limit) || limit < 1) limit = 50;
      if (limit > 500) limit = 500;
      const decisions = deps.bus.getDecisionLogLastN(limit);
      sendJson(res, 200, { decisions });
    } catch {
      sendJson(res, 500, { error: 'internal' });
    }
  });

  // POST /api/config
  router.post('/api/config', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const newConfig = deps.config.update(body);
      sendJson(res, 200, newConfig);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      sendJson(res, 400, { error: message });
    }
  });

  // GET /api/stream (SSE)
  router.get('/api/stream', (req: Request, res: Response) => {
    deps.broadcaster.attach(res);
    // Connection stays open — do not call res.end()
  });

  return router;
}
