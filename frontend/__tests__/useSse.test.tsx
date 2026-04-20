/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSse } from '@/lib/useSse';
import type { StreamEvent } from '@/lib/types';

class MockEventSource {
  static instances: MockEventSource[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  closed = false;
  constructor(public url: string) { MockEventSource.instances.push(this); }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (e: MessageEvent) => void) {
    const arr = this.listeners.get(type) ?? [];
    this.listeners.set(type, arr.filter((x) => x !== fn));
  }
  close() { this.closed = true; }
  emit(kind: StreamEvent['kind'], payload: StreamEvent) {
    const arr = this.listeners.get(kind) ?? [];
    const msg = new MessageEvent(kind, { data: JSON.stringify(payload) });
    for (const fn of arr) fn(msg);
  }
}

beforeEach(() => {
  MockEventSource.instances = [];
  (globalThis as Record<string, unknown>)['EventSource'] = MockEventSource;
});

afterEach(() => { vi.restoreAllMocks(); });

function makeLaunch(addr: `0x${string}`, launchedAt = 1_700_000_000_000) {
  return {
    tokenAddress: addr,
    creator: '0xdddd0000000000000000000000000000000000dd' as `0x${string}`,
    name: 'Test',
    symbol: 'TST',
    totalSupply: '1000',
    launchFee: '0',
    launchedAt,
    launchBlock: '100',
    launchTxHash: '0xabc' as `0x${string}`,
    requestId: '1',
  };
}

function makeMetrics(bnbRaised: number) {
  return {
    bnbRaised: bnbRaised, maxFundsBnb: 24, graduationProgress: bnbRaised / 24,
    fillVelocity: 0.5, uniqueBuyers: 3, whaleConcentration: 0.2,
    totalBuys: 10, totalSells: 1,
    lastUpdatedAt: 1_700_000_100_000, lastUpdatedBlock: '200',
    liquidityAdded: bnbRaised >= 24,
  };
}

describe('useSse', () => {
  it('connects and flips `connected` true on open', async () => {
    const { result } = renderHook(() => useSse('/api/stream'));
    expect(result.current.connected).toBe(false);
    await act(async () => {
      MockEventSource.instances[0]!.onopen?.();
    });
    expect(result.current.connected).toBe(true);
  });

  it('stores curve_update events in the curves map', async () => {
    const { result } = renderHook(() => useSse('/api/stream'));
    const addr = '0x1111111111111111111111111111111111111111' as `0x${string}`;
    await act(async () => {
      MockEventSource.instances[0]!.emit('curve_update', {
        kind: 'curve_update',
        launch: makeLaunch(addr),
        metrics: makeMetrics(5),
      });
    });
    await waitFor(() => expect(result.current.curves.size).toBe(1));
    expect(result.current.curves.get(addr)?.metrics.bnbRaised).toBe(5);
  });

  it('caps decision log to 200 entries', async () => {
    const { result } = renderHook(() => useSse('/api/stream'));
    const es = MockEventSource.instances[0]!;
    await act(async () => {
      for (let i = 0; i < 250; i++) {
        es.emit('decision', {
          kind: 'decision',
          entry: {
            id: `id-${i}`,
            timestamp: 1_700_000_000_000 + i,
            tokenAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
            action: 'SCORED',
          },
        });
      }
    });
    await waitFor(() => expect(result.current.decisions.length).toBe(200));
    // Newest first → first entry is id-249.
    expect(result.current.decisions[0]?.id).toBe('id-249');
  });

  it('updates config on config_changed', async () => {
    const { result } = renderHook(() => useSse('/api/stream'));
    const es = MockEventSource.instances[0]!;
    await act(async () => {
      es.emit('config_changed', {
        kind: 'config_changed',
        config: { autonomousMode: true, buyAmountBnb: 0.05, graduationThreshold: 80 },
      });
    });
    await waitFor(() => expect(result.current.config?.autonomousMode).toBe(true));
    expect(result.current.config?.buyAmountBnb).toBe(0.05);
  });

  it('closes EventSource on unmount', async () => {
    const { unmount } = renderHook(() => useSse('/api/stream'));
    unmount();
    expect(MockEventSource.instances[0]!.closed).toBe(true);
  });
});
