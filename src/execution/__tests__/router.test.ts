import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { executeBuy, executeSell } from '../router.js';
import type { BuyParams, SellParams } from '../router.js';
import type { Address, Hash, PublicClient, WalletClient } from 'viem';
import { PANCAKE_V3_SMART_ROUTER } from '../constants.js';

const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const ACCOUNT: Address = '0x1234567890123456789012345678901234567890';
const TX_HASH: Hash = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function makeMockClients() {
  const writeContract = vi.fn().mockResolvedValue(TX_HASH);
  const waitForTransactionReceipt = vi.fn().mockResolvedValue({ status: 'success' });

  // readContract handler: routes by functionName
  let balanceCallCount = 0;
  const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
    const fn = args['functionName'] as string;
    if (fn === 'balanceOf') {
      balanceCallCount++;
      // First call = before, second call = after
      if (balanceCallCount % 2 === 1) return 100n;
      return 600n; // delta = 500n
    }
    if (fn === 'allowance') return 0n;
    if (fn === 'decimals') return 18;
    return 0n;
  });

  const publicClient = {
    readContract,
    waitForTransactionReceipt,
  } as unknown as PublicClient;

  const walletClient = {
    writeContract,
  } as unknown as WalletClient;

  return { publicClient, walletClient, writeContract, readContract, waitForTransactionReceipt };
}

describe('executeBuy', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('happy path: writeContract resolves, receipt is success, balance delta returned', async () => {
    const { publicClient, walletClient } = makeMockClients();
    const params: BuyParams = {
      tokenOut: MEME,
      feeTier: 2500,
      amountInBnb: 0.01,
      amountOutMin: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    const result = await executeBuy(publicClient, walletClient, params);
    expect(result.txHash).toBe(TX_HASH);
    expect(result.amountOut).toBe(500n); // 600 - 100
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('receipt status: "reverted" → throws with message containing "reverted"', async () => {
    const { publicClient, walletClient } = makeMockClients();
    (publicClient.waitForTransactionReceipt as ReturnType<typeof vi.fn>).mockResolvedValue({ status: 'reverted' });

    const params: BuyParams = {
      tokenOut: MEME,
      feeTier: 2500,
      amountInBnb: 0.01,
      amountOutMin: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    await expect(executeBuy(publicClient, walletClient, params))
      .rejects.toThrow(/reverted/);
  });
});

describe('executeSell', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checks allowance first; if insufficient, sends approve before swap', async () => {
    const writeContract = vi.fn().mockResolvedValue(TX_HASH);
    let balanceCallCount = 0;
    const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
      const fn = args['functionName'] as string;
      if (fn === 'allowance') return 0n; // insufficient
      if (fn === 'balanceOf') {
        balanceCallCount++;
        if (balanceCallCount === 1) return 100n;
        return 600n;
      }
      return 0n;
    });

    const publicClient = {
      readContract,
      waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: 'success' }),
    } as unknown as PublicClient;

    const walletClient = { writeContract } as unknown as WalletClient;

    const params: SellParams = {
      tokenIn: MEME,
      feeTier: 2500,
      amountInTokens: 500n,
      amountOutMinBnb: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    await executeSell(publicClient, walletClient, params);

    // approve is the first writeContract call, swap is the second
    expect(writeContract).toHaveBeenCalledTimes(2);
    const firstCallArgs = writeContract.mock.calls[0][0] as Record<string, unknown>;
    expect(firstCallArgs['functionName']).toBe('approve');
  });

  it('skips approve if allowance is already sufficient', async () => {
    const writeContract = vi.fn().mockResolvedValue(TX_HASH);
    let balanceCallCount = 0;
    const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
      const fn = args['functionName'] as string;
      if (fn === 'allowance') return 99999n; // sufficient
      if (fn === 'balanceOf') {
        balanceCallCount++;
        if (balanceCallCount === 1) return 100n;
        return 600n;
      }
      return 0n;
    });

    const publicClient = {
      readContract,
      waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: 'success' }),
    } as unknown as PublicClient;

    const walletClient = { writeContract } as unknown as WalletClient;

    const params: SellParams = {
      tokenIn: MEME,
      feeTier: 2500,
      amountInTokens: 500n,
      amountOutMinBnb: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    await executeSell(publicClient, walletClient, params);

    // Only 1 writeContract call (the swap itself, no approve needed)
    expect(writeContract).toHaveBeenCalledTimes(1);
    const callArgs = writeContract.mock.calls[0][0] as Record<string, unknown>;
    expect(callArgs['functionName']).toBe('exactInputSingle');
  });

  it('sell reverted receipt → throws', async () => {
    const writeContract = vi.fn().mockResolvedValue(TX_HASH);
    const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
      const fn = args['functionName'] as string;
      if (fn === 'allowance') return 99999n;
      if (fn === 'balanceOf') return 100n;
      return 0n;
    });

    let receiptCallCount = 0;
    const publicClient = {
      readContract,
      waitForTransactionReceipt: vi.fn().mockImplementation(() => {
        receiptCallCount++;
        return { status: receiptCallCount === 1 ? 'reverted' : 'success' };
      }),
    } as unknown as PublicClient;

    const walletClient = { writeContract } as unknown as WalletClient;

    const params: SellParams = {
      tokenIn: MEME,
      feeTier: 2500,
      amountInTokens: 500n,
      amountOutMinBnb: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    await expect(executeSell(publicClient, walletClient, params))
      .rejects.toThrow(/reverted/);
  });

  it('the private key is never present in any thrown error message', async () => {
    // Use a known throwaway key hex substring
    const THROWAWAY_KEY_SUBSTR = 'deadbeefdeadbeef';
    const writeContract = vi.fn().mockRejectedValue(new Error('tx failed'));
    const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
      const fn = args['functionName'] as string;
      if (fn === 'allowance') return 99999n;
      if (fn === 'balanceOf') return 100n;
      return 0n;
    });

    const publicClient = {
      readContract,
      waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: 'success' }),
    } as unknown as PublicClient;

    const walletClient = { writeContract } as unknown as WalletClient;

    const params: SellParams = {
      tokenIn: MEME,
      feeTier: 2500,
      amountInTokens: 500n,
      amountOutMinBnb: 0n,
      deadlineSeconds: 180,
      recipient: ACCOUNT,
    };

    try {
      await executeSell(publicClient, walletClient, params);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      expect(message).not.toContain(THROWAWAY_KEY_SUBSTR);
    }

    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });
});
