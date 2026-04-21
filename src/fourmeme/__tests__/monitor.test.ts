import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FourMemeMonitor } from '../monitor.js';
import type { PublicClient } from 'viem';
import { zeroAddress } from 'viem';

describe('FourMemeMonitor', () => {
  let clientMock: any;
  let monitor: FourMemeMonitor;

  beforeEach(() => {
    vi.useFakeTimers();
    clientMock = {
      watchContractEvent: vi.fn<(args: any) => any>().mockReturnValue(vi.fn()),
      readContract: vi.fn(),
      getBlock: vi.fn(),
    };
    monitor = new FourMemeMonitor({
      client: clientMock as unknown as PublicClient,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('subscribes to four events on start', async () => {
    await monitor.start();
    expect(clientMock.watchContractEvent).toHaveBeenCalledTimes(4);
    const calls = clientMock.watchContractEvent.mock.calls;
    const events = calls.map((c: any) => c[0].eventName);
    expect(events).toContain('TokenCreate');
    expect(events).toContain('TokenPurchase');
    expect(events).toContain('TokenSale');
    expect(events).toContain('LiquidityAdded');
  });

  it('handles TokenCreate and skips non-BNB quote', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    
    clientMock.readContract.mockResolvedValue([
      0n, zeroAddress, '0xnon-bnb', 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, false
    ]);

    let errEmitted = false;
    monitor.on('error', (e) => {
      if (e.message.includes('skipping_non_bnb_quote')) errEmitted = true;
    });

    await onCreate([{ args: { token: '0x123' }, blockNumber: 1n, transactionHash: '0xabc' }]);
    
    expect(errEmitted).toBe(true);
    expect(monitor.getTrackedTokens().length).toBe(0);
  });

  it('handles TokenCreate and tracks BNB quote', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    
    clientMock.readContract.mockResolvedValue([
      0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, false
    ]);
    clientMock.getBlock.mockResolvedValue({ timestamp: 1000n });

    let launchEmitted = false;
    monitor.on('launch', () => launchEmitted = true);

    await onCreate([{ args: { token: '0x123', creator: '0xabc', name: 'N', symbol: 'S', totalSupply: 1n, launchFee: 0n, requestId: 1n }, blockNumber: 1n, transactionHash: '0xabc' }]);
    
    // Wait for async handler
    await new Promise(r => process.nextTick(r));
    
    expect(launchEmitted).toBe(true);
    expect(monitor.getTrackedTokens().length).toBe(1);
  });

  it('handles purchases', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    clientMock.readContract.mockResolvedValue([0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, false]);
    clientMock.getBlock.mockResolvedValue({ timestamp: 1000n });
    await onCreate([{ args: { token: '0x123', creator: '0xabc', name: 'N', symbol: 'S', totalSupply: 1n, launchFee: 0n, requestId: 1n }, blockNumber: 1n, transactionHash: '0xabc' }]);
    await new Promise(r => process.nextTick(r));

    const onPurchase = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenPurchase')[0].onLogs;
    
    let updateEmitted = false;
    monitor.on('curve_update', () => updateEmitted = true);

    onPurchase([{ args: { token: '0x123', account: '0xabc', cost: 1n * 10n ** 18n, amount: 10n }, blockNumber: 2n }]);
    
    expect(updateEmitted).toBe(true);
    expect(monitor.getMetrics('0x123' as any)?.totalBuys).toBe(1);
    expect(monitor.getMetrics('0x123' as any)?.bnbRaised).toBe(1);
  });

  it('ignores purchases for untracked tokens', async () => {
    await monitor.start();
    const onPurchase = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenPurchase')[0].onLogs;
    expect(() => onPurchase([{ args: { token: '0xfake' }, blockNumber: 2n }])).not.toThrow();
  });

  it('handles LiquidityAdded for graduation', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    clientMock.readContract.mockResolvedValue([0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, false]);
    clientMock.getBlock.mockResolvedValue({ timestamp: 1000n });
    await onCreate([{ args: { token: '0x123', creator: '0xabc', name: 'N', symbol: 'S', totalSupply: 1n, launchFee: 0n, requestId: 1n }, blockNumber: 1n, transactionHash: '0xabc' }]);
    await new Promise(r => process.nextTick(r));

    const onLiq = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'LiquidityAdded')[0].onLogs;
    
    let gradEmitted = 0;
    monitor.on('graduation', (e) => {
      if (e.trigger === 'liquidity_added') gradEmitted++;
    });

    onLiq([{ args: { token0: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', token1: '0x123' } }]);
    onLiq([{ args: { token0: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', token1: '0x123' } }]); // duplicate should be ignored
    
    expect(gradEmitted).toBe(1);
  });

  it('reconciles and fires graduation if funds reached max', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    clientMock.readContract.mockResolvedValue([0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, false]);
    clientMock.getBlock.mockResolvedValue({ timestamp: 1000n });
    await onCreate([{ args: { token: '0x123', creator: '0xabc', name: 'N', symbol: 'S', totalSupply: 1n, launchFee: 0n, requestId: 1n }, blockNumber: 1n, transactionHash: '0xabc' }]);
    await new Promise(r => process.nextTick(r));

    let gradEmitted = false;
    monitor.on('graduation', (e) => {
      if (e.trigger === 'funds_reached_max') gradEmitted = true;
    });

    clientMock.readContract.mockResolvedValue([0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, 24n * 10n ** 18n, false]);
    
    await vi.advanceTimersByTimeAsync(15000); // Trigger reconciliation
    
    expect(gradEmitted).toBe(true);
  });

  it('halts poller after 3 consecutive errors', async () => {
    await monitor.start();
    const onCreate = clientMock.watchContractEvent.mock.calls.find((c: any) => c[0].eventName === 'TokenCreate')[0].onLogs;
    clientMock.readContract.mockResolvedValue([0n, zeroAddress, zeroAddress, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 24n * 10n ** 18n, false]);
    clientMock.getBlock.mockResolvedValue({ timestamp: 1000n });
    await onCreate([{ args: { token: '0x123', creator: '0xabc', name: 'N', symbol: 'S', totalSupply: 1n, launchFee: 0n, requestId: 1n }, blockNumber: 1n, transactionHash: '0xabc' }]);
    await new Promise(r => process.nextTick(r));

    let halted = false;
    monitor.on('error', e => {
      if (e.message.includes('halted')) halted = true;
    });

    clientMock.readContract.mockRejectedValue(new Error('fail'));

    await vi.advanceTimersByTimeAsync(15000 * 3);
    
    expect(halted).toBe(true);
  });

  it('stop unwatches and clears intervals', async () => {
    await monitor.start();
    const unwatch = clientMock.watchContractEvent.mock.results[0].value;
    await monitor.stop();
    expect(unwatch).toHaveBeenCalled();
  });
});
