import { describe, it, expect } from 'vitest';
import { RuntimeConfigStore } from '../configStore.js';
import type { RuntimeConfig } from '../types.js';

const initial: RuntimeConfig = {
  autonomousMode: false,
  buyAmountBnb: 0.01,
  graduationThreshold: 75,
};

describe('RuntimeConfigStore', () => {
  it('get() returns the initial config', () => {
    const store = new RuntimeConfigStore(initial);
    expect(store.get()).toEqual(initial);
  });

  it('update({ autonomousMode: true }) merges and returns new config', () => {
    const store = new RuntimeConfigStore(initial);
    const result = store.update({ autonomousMode: true });
    expect(result.autonomousMode).toBe(true);
    expect(store.get().autonomousMode).toBe(true);
    // Other fields unchanged
    expect(result.buyAmountBnb).toBe(0.01);
  });

  it('Invalid types throw: update({ autonomousMode: "yes" })', () => {
    const store = new RuntimeConfigStore(initial);
    // Force bad type to test runtime validation
    expect(() => store.update({ autonomousMode: 'yes' as unknown as boolean }))
      .toThrow('autonomousMode must be boolean');
  });

  it('buyAmountBnb: 0 throws', () => {
    const store = new RuntimeConfigStore(initial);
    expect(() => store.update({ buyAmountBnb: 0 })).toThrow();
  });

  it('buyAmountBnb: -1 throws', () => {
    const store = new RuntimeConfigStore(initial);
    expect(() => store.update({ buyAmountBnb: -1 })).toThrow();
  });

  it('buyAmountBnb: 100 throws (over cap)', () => {
    const store = new RuntimeConfigStore(initial);
    expect(() => store.update({ buyAmountBnb: 100 })).toThrow();
  });

  it('graduationThreshold: 150 throws', () => {
    const store = new RuntimeConfigStore(initial);
    expect(() => store.update({ graduationThreshold: 150 })).toThrow();
  });

  it('graduationThreshold: 75 succeeds', () => {
    const store = new RuntimeConfigStore({ ...initial, graduationThreshold: 50 });
    const result = store.update({ graduationThreshold: 75 });
    expect(result.graduationThreshold).toBe(75);
  });

  it('on("change", listener) fires with the new config after update', () => {
    const store = new RuntimeConfigStore(initial);
    const received: RuntimeConfig[] = [];
    store.on('change', (cfg) => received.push(cfg));

    store.update({ buyAmountBnb: 0.05 });

    expect(received).toHaveLength(1);
    expect(received[0].buyAmountBnb).toBe(0.05);
  });
});
