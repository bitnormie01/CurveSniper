import { EventEmitter } from 'node:events';
import type { StreamEvent, DecisionLogEntry } from './types.js';

type EventBusMap = {
  event: [StreamEvent];
};

/**
 * Unified event bus. All orchestrator events flow through here;
 * SSE subscribers listen on the single 'event' channel.
 */
export class OrchestratorEventBus extends EventEmitter<EventBusMap> {
  private decisionLog: DecisionLogEntry[] = [];
  private capacity: number;

  constructor(decisionLogCapacity: number = 500) {
    super();
    this.capacity = decisionLogCapacity;
  }

  publish(event: StreamEvent): void {
    if (event.kind === 'decision') {
      this.decisionLog.push(event.entry);
      if (this.decisionLog.length > this.capacity) {
        this.decisionLog.shift();
      }
    }
    this.emit('event', event);
  }

  getDecisionLog(): readonly DecisionLogEntry[] {
    return [...this.decisionLog];
  }

  getDecisionLogLastN(n: number): readonly DecisionLogEntry[] {
    const start = Math.max(0, this.decisionLog.length - n);
    return this.decisionLog.slice(start);
  }

  clearDecisionLog(): void {
    this.decisionLog = [];
  }
}
