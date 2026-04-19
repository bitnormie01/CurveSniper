import { describe, it, expect, vi } from 'vitest';
import { findBestPool, computePriceBnbPerToken, readPoolPrice } from '../pool.js';
import type { PoolInfo } from '../pool.js';
import type { Address, PublicClient } from 'viem';
import { WBNB } from '../constants.js';

const ZERO_ADDR: Address = '0x0000000000000000000000000000000000000000';
const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function makePublicClient(overrides: Record<string, unknown> = {}): PublicClient {
  return overrides as unknown as PublicClient;
}

describe('findBestPool', () => {
  it('factory returns zero address for all tiers → returns null', async () => {
    const client = makePublicClient({
      readContract: vi.fn().mockResolvedValue(ZERO_ADDR),
      multicall: vi.fn(),
    });

    const result = await findBestPool(client, MEME);
    expect(result).toBeNull();
  });

  it('first tier returns a pool with liquidity > 0 → returns that pool', async () => {
    const poolAddr: Address = '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
    const readContract = vi.fn().mockResolvedValue(poolAddr);
    const multicall = vi.fn().mockResolvedValue([
      { status: 'success', result: MEME },                    // token0
      { status: 'success', result: WBNB },                    // token1
      { status: 'success', result: [79228162514264337593543950336n, 0, 0, 0, 0, 0, true] as const }, // slot0
      { status: 'success', result: 1000n },                   // liquidity
    ]);

    const client = makePublicClient({ readContract, multicall });
    const result = await findBestPool(client, MEME);

    expect(result).not.toBeNull();
    expect(result!.pool).toBe(poolAddr);
    expect(result!.feeTier).toBe(100);
    expect(result!.liquidity).toBe(1000n);
  });

  it('first two tiers return pool with zero liquidity, third returns non-zero → returns the third', async () => {
    let callCount = 0;
    const poolAddr: Address = '0xCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';
    const readContract = vi.fn().mockResolvedValue(poolAddr);
    const multicall = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount <= 2) {
        return [
          { status: 'success', result: MEME },
          { status: 'success', result: WBNB },
          { status: 'success', result: [79228162514264337593543950336n, 0, 0, 0, 0, 0, true] as const },
          { status: 'success', result: 0n }, // zero liquidity
        ];
      }
      return [
        { status: 'success', result: MEME },
        { status: 'success', result: WBNB },
        { status: 'success', result: [79228162514264337593543950336n, 0, 0, 0, 0, 0, true] as const },
        { status: 'success', result: 500n },
      ];
    });

    const client = makePublicClient({ readContract, multicall });
    const result = await findBestPool(client, MEME);

    expect(result).not.toBeNull();
    expect(result!.feeTier).toBe(2500); // third tier
  });

  it('factory throws on first tier, succeeds on second → returns the second', async () => {
    let callCount = 0;
    const poolAddr: Address = '0xDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD';
    const readContract = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount === 1) throw new Error('RPC fail');
      return poolAddr;
    });
    const multicall = vi.fn().mockResolvedValue([
      { status: 'success', result: MEME },
      { status: 'success', result: WBNB },
      { status: 'success', result: [79228162514264337593543950336n, 0, 0, 0, 0, 0, true] as const },
      { status: 'success', result: 1000n },
    ]);

    const client = makePublicClient({ readContract, multicall });
    const result = await findBestPool(client, MEME);

    expect(result).not.toBeNull();
    expect(result!.feeTier).toBe(500); // second tier
  });
});

describe('computePriceBnbPerToken', () => {
  // sqrtPriceX96 = 2^96 → p = (2^96 / 2^96)^2 = 1.0 (in raw units)
  // With both tokens 18 decimals, human price = 1.0 * 10^(18-18) = 1.0
  const PRICE_1_0 = 79228162514264337593543950336n; // 2^96

  it('meme=token0, WBNB=token1, both 18 decimals → price ≈ 1.0', () => {
    const pool: PoolInfo = {
      pool: '0x1111111111111111111111111111111111111111' as Address,
      feeTier: 500,
      token0: MEME,
      token1: WBNB,
      liquidity: 1000n,
      sqrtPriceX96: PRICE_1_0,
    };

    const price = computePriceBnbPerToken(pool, MEME, 18);
    expect(price).toBeCloseTo(1.0, 2);
  });

  it('WBNB=token0, meme=token1 → price is correctly inverted', () => {
    const pool: PoolInfo = {
      pool: '0x1111111111111111111111111111111111111111' as Address,
      feeTier: 500,
      token0: WBNB,
      token1: MEME,
      liquidity: 1000n,
      sqrtPriceX96: PRICE_1_0,
    };

    const price = computePriceBnbPerToken(pool, MEME, 18);
    // raw p = 1.0, human p = 1.0 * 10^(18-18) = 1.0 (meme per WBNB)
    // BNB per meme = 1/1.0 = 1.0
    expect(price).toBeCloseTo(1.0, 2);
  });

  it('non-18 decimals meme with 9 decimals → decimal normalization correct', () => {
    // sqrtPriceX96 = 2^96, raw p = 1.0
    // meme=token0 (9 dec), WBNB=token1 (18 dec)
    // human price = 1.0 * 10^(9 - 18) = 1e-9 BNB per raw-meme
    // This means 1 meme (human) = 1e-9 BNB
    const pool: PoolInfo = {
      pool: '0x1111111111111111111111111111111111111111' as Address,
      feeTier: 500,
      token0: MEME,
      token1: WBNB,
      liquidity: 1000n,
      sqrtPriceX96: PRICE_1_0,
    };

    const price = computePriceBnbPerToken(pool, MEME, 9);
    expect(price).toBeCloseTo(1e-9, 12);
  });
});

describe('readPoolPrice', () => {
  it('slot0 rejects → returns 0', async () => {
    const client = makePublicClient({
      readContract: vi.fn().mockRejectedValue(new Error('RPC fail')),
    });

    const pool: PoolInfo = {
      pool: '0x1111111111111111111111111111111111111111' as Address,
      feeTier: 500,
      token0: MEME,
      token1: WBNB,
      liquidity: 1000n,
      sqrtPriceX96: 79228162514264337593543950336n,
    };

    const price = await readPoolPrice(client, pool, MEME, 18);
    expect(price).toBe(0);
  });
});
