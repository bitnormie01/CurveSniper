import type { Address, Hash, PublicClient, WalletClient } from 'viem';
import { parseEther } from 'viem';
import { SMART_ROUTER_ABI } from './abi/smartRouter.js';
import { ERC20_ABI } from './abi/erc20.js';
import { PANCAKE_V3_SMART_ROUTER, WBNB } from './constants.js';

export interface BuyParams {
  tokenOut: Address;
  feeTier: number;
  amountInBnb: number;          // human BNB, e.g. 0.01
  amountOutMin: bigint;         // raw token units
  deadlineSeconds: number;
  recipient: Address;
}

export interface SellParams {
  tokenIn: Address;
  feeTier: number;
  amountInTokens: bigint;       // raw token units
  amountOutMinBnb: bigint;      // raw WBNB wei
  deadlineSeconds: number;
  recipient: Address;
}

/**
 * Helper to build the writeContract overrides viem requires when
 * the WalletClient type parameter is generic. We pass `account: null`
 * and `chain: null` to tell viem "use what was already configured on
 * the client at construction time". This is safe because
 * createExecutionClients() always constructs the walletClient with
 * both account and chain pre-attached.
 *
 * Without these nulls viem's strict TS overloads refuse to compile
 * because the generic WalletClient doesn't carry the account/chain
 * type in its signature.
 */
const CLIENT_OVERRIDES = { chain: null, account: null } as const;

/**
 * Execute a buy swap: BNB → meme token via PancakeSwap V3 SmartRouter.
 * Sends BNB as msg.value; the router wraps it to WBNB internally.
 */
export async function executeBuy(
  publicClient: PublicClient,
  walletClient: WalletClient,
  params: BuyParams,
): Promise<{ txHash: Hash; amountOut: bigint }> {
  const amountInWei = parseEther(params.amountInBnb.toString());

  // Snapshot token balance before the swap
  let balanceBefore: bigint;
  try {
    balanceBefore = await publicClient.readContract({
      address: params.tokenOut,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [params.recipient],
    });
  } catch (err) {
    throw new Error(`buy: failed to read pre-swap balance: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Execute the swap
  let hash: Hash;
  try {
    hash = await walletClient.writeContract({
      ...CLIENT_OVERRIDES,
      address: PANCAKE_V3_SMART_ROUTER,
      abi: SMART_ROUTER_ABI,
      functionName: 'exactInputSingle',
      args: [{
        tokenIn: WBNB,
        tokenOut: params.tokenOut,
        fee: params.feeTier,
        recipient: params.recipient,
        amountIn: amountInWei,
        amountOutMinimum: params.amountOutMin,
        sqrtPriceLimitX96: 0n,
      }],
      value: amountInWei,
    });
  } catch (err) {
    throw new Error(`buy: writeContract failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Wait for receipt
  let receipt;
  try {
    receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
  } catch (err) {
    throw new Error(`buy: waitForTransactionReceipt failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (receipt.status !== 'success') {
    throw new Error('buy: transaction reverted');
  }

  // Read balance after to compute actual amountOut (robust for fee-on-transfer tokens)
  let balanceAfter: bigint;
  try {
    balanceAfter = await publicClient.readContract({
      address: params.tokenOut,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [params.recipient],
    });
  } catch (err) {
    throw new Error(`buy: failed to read post-swap balance: ${err instanceof Error ? err.message : String(err)}`);
  }

  const amountOut = balanceAfter - balanceBefore;

  return { txHash: hash, amountOut };
}

/**
 * Execute a sell swap: meme token → WBNB via PancakeSwap V3 SmartRouter.
 * Checks and sets allowance before swapping.
 */
export async function executeSell(
  publicClient: PublicClient,
  walletClient: WalletClient,
  params: SellParams,
): Promise<{ txHash: Hash; amountOut: bigint }> {
  // Check allowance; approve if insufficient
  try {
    const currentAllowance = await publicClient.readContract({
      address: params.tokenIn,
      abi: ERC20_ABI,
      functionName: 'allowance',
      args: [params.recipient, PANCAKE_V3_SMART_ROUTER],
    });

    if (currentAllowance < params.amountInTokens) {
      const maxUint256 = 2n ** 256n - 1n;
      const approveHash = await walletClient.writeContract({
        ...CLIENT_OVERRIDES,
        address: params.tokenIn,
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [PANCAKE_V3_SMART_ROUTER, maxUint256],
      });

      const approveReceipt = await publicClient.waitForTransactionReceipt({
        hash: approveHash,
        timeout: 60_000,
      });

      if (approveReceipt.status !== 'success') {
        throw new Error('approve reverted');
      }
    }
  } catch (err) {
    throw new Error(`sell: approve failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Snapshot WBNB balance before
  let wbnbBefore: bigint;
  try {
    wbnbBefore = await publicClient.readContract({
      address: WBNB,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [params.recipient],
    });
  } catch (err) {
    throw new Error(`sell: failed to read pre-swap WBNB balance: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Execute the sell swap
  let hash: Hash;
  try {
    hash = await walletClient.writeContract({
      ...CLIENT_OVERRIDES,
      address: PANCAKE_V3_SMART_ROUTER,
      abi: SMART_ROUTER_ABI,
      functionName: 'exactInputSingle',
      args: [{
        tokenIn: params.tokenIn,
        tokenOut: WBNB,
        fee: params.feeTier,
        recipient: params.recipient,
        amountIn: params.amountInTokens,
        amountOutMinimum: params.amountOutMinBnb,
        sqrtPriceLimitX96: 0n,
      }],
      value: 0n,
    });
  } catch (err) {
    throw new Error(`sell: writeContract failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Wait for receipt
  let receipt;
  try {
    receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
  } catch (err) {
    throw new Error(`sell: waitForTransactionReceipt failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (receipt.status !== 'success') {
    throw new Error('sell: transaction reverted');
  }

  // Read WBNB balance after
  let wbnbAfter: bigint;
  try {
    wbnbAfter = await publicClient.readContract({
      address: WBNB,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [params.recipient],
    });
  } catch (err) {
    throw new Error(`sell: failed to read post-swap WBNB balance: ${err instanceof Error ? err.message : String(err)}`);
  }

  const amountOut = wbnbAfter - wbnbBefore;

  return { txHash: hash, amountOut };
}
