import {
  createPublicClient,
  createWalletClient,
  http,
  type WalletClient,
  type PublicClient,
  type Address,
  type Chain,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bsc } from 'viem/chains';

export interface ExecutionClients {
  publicClient: PublicClient;
  walletClient: WalletClient;
  account: Address;
}

/**
 * Creates viem wallet + public clients for the execution agent.
 * Reads EXECUTOR_PRIVATE_KEY from env. Never logs it.
 */
export function createExecutionClients(): ExecutionClients {
  const pk = process.env['EXECUTOR_PRIVATE_KEY'];

  if (!pk || !pk.startsWith('0x') || pk.length !== 66) {
    throw new Error('EXECUTOR_PRIVATE_KEY must be a 0x-prefixed 32-byte hex string');
  }

  // Build transport from BSC RPC env vars (same pattern as phase 1 RPC client)
  const rpcUrl = process.env['BSC_RPC_URL'] || 'https://bsc-dataseed1.binance.org';
  const transport = http(rpcUrl);

  const account = privateKeyToAccount(pk as `0x${string}`);

  const publicClient = createPublicClient({
    chain: bsc,
    transport,
  });

  const walletClient = createWalletClient({
    account,
    chain: bsc,
    transport,
  });

  return {
    publicClient,
    walletClient,
    account: account.address,
  };
}
