import { describe, it, expect } from 'vitest';
import { PositionManager } from '../positionManager.js';
import type { Position } from '../types.js';
import type { Address, Hash } from 'viem';

function makePosition(overrides: Partial<Position> = {}): Position {
  return {
    tokenAddress: '0x1111111111111111111111111111111111111111' as Address,
    poolAddress: '0x2222222222222222222222222222222222222222' as Address,
    feeTier: 2500,
    entryPriceBnb: 0.001,
    amountTokens: 1000000n,
    takeProfitBnb: 0.002,
    stopLossBnb: 0.0007,
    openedAt: Date.now(),
    buyTxHash: '0xaaa' as Hash,
    status: 'open',
    ...overrides,
  };
}

describe('PositionManager', () => {
  it('open adds a position; get returns it; has is true', () => {
    const pm = new PositionManager();
    const pos = makePosition();
    pm.open(pos);
    expect(pm.has(pos.tokenAddress)).toBe(true);
    expect(pm.get(pos.tokenAddress)).toBe(pos);
  });

  it('Address keying is case-insensitive', () => {
    const pm = new PositionManager();
    const pos = makePosition({ tokenAddress: '0xAbCdEf1234567890AbCdEf1234567890AbCdEf12' as Address });
    pm.open(pos);
    expect(pm.has('0xabcdef1234567890abcdef1234567890abcdef12' as Address)).toBe(true);
    expect(pm.has('0xABCDEF1234567890ABCDEF1234567890ABCDEF12' as Address)).toBe(true);
    expect(pm.get('0xabcdef1234567890abcdef1234567890abcdef12' as Address)).toBe(pos);
  });

  it('open throws when countOpen() >= maxOpen', () => {
    const pm = new PositionManager(2);
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000001' as Address }));
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000002' as Address }));
    expect(() => pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000003' as Address }))).toThrow('max open positions reached');
  });

  it('close updates status + closedAt and returns the merged position', () => {
    const pm = new PositionManager();
    const pos = makePosition();
    pm.open(pos);
    const closed = pm.close(pos.tokenAddress, { status: 'closed_tp', closedAt: 99999 });
    expect(closed).toBeDefined();
    expect(closed!.status).toBe('closed_tp');
    expect(closed!.closedAt).toBe(99999);
    expect(closed!.entryPriceBnb).toBe(pos.entryPriceBnb);
  });

  it('close on unknown token returns undefined', () => {
    const pm = new PositionManager();
    expect(pm.close('0xdead' as Address, { status: 'closed_sl', closedAt: 1 })).toBeUndefined();
  });

  it('listOpen() returns only positions with status === "open"', () => {
    const pm = new PositionManager();
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000001' as Address }));
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000002' as Address }));
    pm.close('0x0000000000000000000000000000000000000001' as Address, { status: 'closed_tp', closedAt: 1 });
    const openList = pm.listOpen();
    expect(openList).toHaveLength(1);
    expect(openList[0].tokenAddress).toBe('0x0000000000000000000000000000000000000002');
  });

  it('listAll() returns all positions including closed ones', () => {
    const pm = new PositionManager();
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000001' as Address }));
    pm.open(makePosition({ tokenAddress: '0x0000000000000000000000000000000000000002' as Address }));
    pm.close('0x0000000000000000000000000000000000000001' as Address, { status: 'closed_sl', closedAt: 1 });
    expect(pm.listAll()).toHaveLength(2);
  });
});
