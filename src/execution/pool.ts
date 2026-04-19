import type { Address, PublicClient } from 'viem';
import { V3_FACTORY_ABI } from './abi/v3Factory.js';
import { V3_POOL_ABI } from './abi/v3Pool.js';
import { PANCAKE_V3_FACTORY, WBNB, FEE_TIERS } from './constants.js';

export interface PoolInfo {
  pool: Address;
  feeTier: number;
  token0: Address;
  token1: Address;
  liquidity: bigint;
  sqrtPriceX96: bigint;
}

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

/**
 * Discovers the best PancakeSwap V3 pool for a meme token paired with WBNB.
 * Tries fee tiers in order (100, 500, 2500, 10000). Returns the first pool
 * with non-zero liquidity, or null if none is found.
 */
export async function findBestPool(
  publicClient: PublicClient,
  tokenAddress: Address,
): Promise<PoolInfo | null> {
  for (const fee of FEE_TIERS) {
    try {
      const poolAddress = await publicClient.readContract({
        address: PANCAKE_V3_FACTORY,
        abi: V3_FACTORY_ABI,
        functionName: 'getPool',
        args: [tokenAddress, WBNB, fee],
      });

      if (!poolAddress || poolAddress === ZERO_ADDRESS) {
        continue;
      }

      // Batch-read pool state via multicall
      const results = await publicClient.multicall({
        contracts: [
          {
            address: poolAddress,
            abi: V3_POOL_ABI,
            functionName: 'token0',
          },
          {
            address: poolAddress,
            abi: V3_POOL_ABI,
            functionName: 'token1',
          },
          {
            address: poolAddress,
            abi: V3_POOL_ABI,
            functionName: 'slot0',
          },
          {
            address: poolAddress,
            abi: V3_POOL_ABI,
            functionName: 'liquidity',
          },
        ],
      });

      const token0Result = results[0];
      const token1Result = results[1];
      const slot0Result = results[2];
      const liquidityResult = results[3];

      if (
        token0Result.status !== 'success' ||
        token1Result.status !== 'success' ||
        slot0Result.status !== 'success' ||
        liquidityResult.status !== 'success'
      ) {
        continue;
      }

      const liquidity = liquidityResult.result;
      if (liquidity === 0n) {
        continue;
      }

      // slot0 returns a tuple: [sqrtPriceX96, tick, ...]
      const slot0Tuple = slot0Result.result as readonly [bigint, number, number, number, number, number, boolean];
      const sqrtPriceX96 = slot0Tuple[0];

      return {
        pool: poolAddress,
        feeTier: fee,
        token0: token0Result.result as Address,
        token1: token1Result.result as Address,
        liquidity,
        sqrtPriceX96,
      };
    } catch {
      // RPC error on this tier — try next
      continue;
    }
  }

  return null;
}

/**
 * Compute the price of the meme token in BNB from pool slot0 data.
 *
 * Uses f64 arithmetic which is adequate for meme token prices at early
 * bonding-curve stages. The raw sqrtPriceX96 is at most ~160 bits, and
 * dividing by 2^96 yields a value well within Float64 range.
 *
 * The raw formula: p = (sqrtPriceX96 / 2^96)^2 = token1_per_token0 in raw units.
 * To get human price: multiply by 10^(decimals0 - decimals1).
 * If meme is token0 (WBNB is token1): BNB per meme = p * 10^(memeDecimals - 18).
 * If meme is token1 (WBNB is token0): BNB per meme = (1/p) * 10^(18 - memeDecimals).
 *   Wait — re-derive: if WBNB=token0, raw p = meme_per_wbnb.
 *   BNB per meme = 1/p adjusted for decimals.
 *   Actually: human p = raw_p * 10^(dec0 - dec1). If WBNB(18)=token0, meme(D)=token1:
 *   human p = raw_p * 10^(18 - D) = meme_per_wbnb in human units.
 *   BNB per meme = 1 / human_p.
 */
export function computePriceBnbPerToken(
  pool: PoolInfo,
  tokenAddress: Address,
  tokenDecimals: number,
): number {
  const sqrtPrice = Number(pool.sqrtPriceX96) / 2 ** 96;
  const rawPrice = sqrtPrice * sqrtPrice; // token1_per_token0 in raw (wei) units

  const memeIsToken0 = pool.token0.toLowerCase() === tokenAddress.toLowerCase();

  let price: number;
  if (memeIsToken0) {
    // token0 = meme, token1 = WBNB(18)
    // human price (token1 per token0) = rawPrice * 10^(decimals0 - decimals1)
    //                                 = rawPrice * 10^(memeDecimals - 18)
    // This gives: WBNB per meme token (human)
    price = rawPrice * 10 ** (tokenDecimals - 18);
  } else {
    // token0 = WBNB(18), token1 = meme
    // human price (token1 per token0) = rawPrice * 10^(18 - memeDecimals)
    // This gives: meme per WBNB (human)
    // BNB per meme = 1 / (meme per WBNB)
    const humanPrice = rawPrice * 10 ** (18 - tokenDecimals);
    price = humanPrice > 0 ? 1 / humanPrice : 0;
  }

  if (!Number.isFinite(price) || price < 0) {
    return 0;
  }

  return price;
}

/**
 * Read the current pool price by fetching fresh slot0 data.
 * Returns 0 on any RPC error (the TP/SL poller treats 0 as "skip this tick").
 */
export async function readPoolPrice(
  publicClient: PublicClient,
  pool: PoolInfo,
  tokenAddress: Address,
  tokenDecimals: number,
): Promise<number> {
  try {
    const slot0 = await publicClient.readContract({
      address: pool.pool,
      abi: V3_POOL_ABI,
      functionName: 'slot0',
    });

    // slot0 returns [sqrtPriceX96, tick, ...]
    const freshPool: PoolInfo = {
      ...pool,
      sqrtPriceX96: slot0[0],
    };

    return computePriceBnbPerToken(freshPool, tokenAddress, tokenDecimals);
  } catch {
    return 0;
  }
}
