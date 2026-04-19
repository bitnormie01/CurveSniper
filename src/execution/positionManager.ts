import type { Address } from 'viem';
import type { Position, PositionStatus } from './types.js';

/**
 * In-memory position store. Keyed by lowercased token address.
 * No persistence — restarts lose position state.
 */
export class PositionManager {
  private positions: Map<Address, Position>;
  private maxOpen: number;

  constructor(maxOpen: number = 5) {
    this.positions = new Map();
    this.maxOpen = maxOpen;
  }

  open(position: Position): void {
    if (this.countOpen() >= this.maxOpen) {
      throw new Error('max open positions reached');
    }
    const key = position.tokenAddress.toLowerCase() as Address;
    this.positions.set(key, position);
  }

  close(
    tokenAddress: Address,
    closing: Partial<Position> & { status: PositionStatus; closedAt: number },
  ): Position | undefined {
    const key = tokenAddress.toLowerCase() as Address;
    const existing = this.positions.get(key);
    if (!existing) {
      return undefined;
    }

    const updated: Position = { ...existing, ...closing };
    this.positions.set(key, updated);
    return updated;
  }

  get(tokenAddress: Address): Position | undefined {
    return this.positions.get(tokenAddress.toLowerCase() as Address);
  }

  has(tokenAddress: Address): boolean {
    return this.positions.has(tokenAddress.toLowerCase() as Address);
  }

  listOpen(): readonly Position[] {
    return [...this.positions.values()].filter((p) => p.status === 'open');
  }

  listAll(): readonly Position[] {
    return [...this.positions.values()];
  }

  countOpen(): number {
    return this.listOpen().length;
  }
}
