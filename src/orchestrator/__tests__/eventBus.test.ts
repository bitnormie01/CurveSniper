import { describe, it, expect } from 'vitest';
import { OrchestratorEventBus } from '../eventBus.js';
import { makeDecision } from '../decisionLog.js';
import type { StreamEvent, DecisionLogEntry } from '../types.js';
import type { Address } from 'viem';

const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function decisionEvent(action: 'SCORED' | 'BOUGHT' = 'SCORED'): StreamEvent {
  return {
    kind: 'decision',
    entry: makeDecision({
      tokenAddress: MEME,
      action,
    }),
  };
}

describe('OrchestratorEventBus', () => {
  it('publish of a non-decision event emits "event" but does not touch the decision log', () => {
    const bus = new OrchestratorEventBus();
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    const errorEvent: StreamEvent = { kind: 'error', stage: 'test', message: 'err' };
    bus.publish(errorEvent);

    expect(events).toHaveLength(1);
    expect(bus.getDecisionLog()).toHaveLength(0);
  });

  it('publish of a decision event adds the entry to the log and emits', () => {
    const bus = new OrchestratorEventBus();
    const events: StreamEvent[] = [];
    bus.on('event', (e) => events.push(e));

    bus.publish(decisionEvent());

    expect(events).toHaveLength(1);
    expect(bus.getDecisionLog()).toHaveLength(1);
  });

  it('ring buffer: capacity 3, publish 5 decisions → log length 3, contains last 3', () => {
    const bus = new OrchestratorEventBus(3);

    for (let i = 0; i < 5; i++) {
      const entry = makeDecision({
        tokenAddress: MEME,
        action: 'SCORED',
        reason: `entry-${i}`,
      });
      bus.publish({ kind: 'decision', entry });
    }

    const log = bus.getDecisionLog();
    expect(log).toHaveLength(3);
    expect(log[0].reason).toBe('entry-2');
    expect(log[1].reason).toBe('entry-3');
    expect(log[2].reason).toBe('entry-4');
  });

  it('getDecisionLogLastN(2) returns the last 2 entries', () => {
    const bus = new OrchestratorEventBus();
    for (let i = 0; i < 5; i++) {
      bus.publish(decisionEvent());
    }
    expect(bus.getDecisionLogLastN(2)).toHaveLength(2);
  });

  it('clearDecisionLog() empties the buffer', () => {
    const bus = new OrchestratorEventBus();
    bus.publish(decisionEvent());
    bus.publish(decisionEvent());
    expect(bus.getDecisionLog()).toHaveLength(2);
    bus.clearDecisionLog();
    expect(bus.getDecisionLog()).toHaveLength(0);
  });
});
