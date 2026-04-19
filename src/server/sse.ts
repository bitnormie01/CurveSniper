import type { Response } from 'express';
import type { OrchestratorEventBus } from '../orchestrator/eventBus.js';
import type { StreamEvent } from '../orchestrator/types.js';

export interface SseBroadcaster {
  attach(res: Response): () => void;
  size(): number;
}

/**
 * JSON replacer that converts bigint to string for SSE serialization.
 */
function bigintReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

/**
 * Create an SSE broadcaster that streams OrchestratorEventBus events
 * to connected clients.
 */
export function createSseBroadcaster(bus: OrchestratorEventBus): SseBroadcaster {
  const clients = new Set<Response>();

  return {
    attach(res: Response): () => void {
      // Set SSE headers
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      // Initial comment to confirm connection
      res.write(': connected\n\n');

      clients.add(res);

      // Event listener
      const listener = (event: StreamEvent) => {
        const data = JSON.stringify(event, bigintReplacer);
        res.write(`event: ${event.kind}\ndata: ${data}\n\n`);
      };

      bus.on('event', listener);

      // Heartbeat every 20s
      const heartbeat = setInterval(() => {
        res.write(': ping\n\n');
      }, 20_000);

      // Cleanup function
      const detach = () => {
        clearInterval(heartbeat);
        bus.off('event', listener);
        clients.delete(res);
      };

      // Auto-detach on close
      res.on('close', detach);

      return detach;
    },

    size(): number {
      return clients.size;
    },
  };
}
