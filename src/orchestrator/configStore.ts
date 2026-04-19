import { EventEmitter } from 'node:events';
import type { RuntimeConfig } from './types.js';

type ConfigStoreEventMap = {
  change: [RuntimeConfig];
};

/**
 * In-memory runtime config with validated setters.
 * Emits 'change' whenever the config is updated.
 */
export class RuntimeConfigStore extends EventEmitter<ConfigStoreEventMap> {
  private config: RuntimeConfig;

  constructor(initial: RuntimeConfig) {
    super();
    this.config = { ...initial };
  }

  get(): RuntimeConfig {
    return { ...this.config };
  }

  update(patch: Partial<RuntimeConfig>): RuntimeConfig {
    if ('autonomousMode' in patch) {
      if (typeof patch.autonomousMode !== 'boolean') {
        throw new Error('autonomousMode must be boolean');
      }
    }

    if ('buyAmountBnb' in patch) {
      const v = patch.buyAmountBnb;
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v >= 10) {
        throw new Error('buyAmountBnb must be a finite number > 0 and < 10');
      }
    }

    if ('graduationThreshold' in patch) {
      const v = patch.graduationThreshold;
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) {
        throw new Error('graduationThreshold must be an integer in [0, 100]');
      }
    }

    this.config = { ...this.config, ...patch };
    const snapshot = { ...this.config };
    this.emit('change', snapshot);
    return snapshot;
  }
}
