import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ExecutionAgent } from '../agent.js';
import { PositionManager } from '../positionManager.js';
import type { AgentConfig, BuyRequest, Position, GuardianVerdict } from '../types.js';
import type { ExecutionClients } from '../wallet.js';
import type { Address, Hash, PublicClient, WalletClient } from 'viem';

// Mock the pool and router modules
vi.mock('../pool.js', () => ({
  findBestPool: vi.fn(),
  readPoolPrice: vi.fn(),
  computePriceBnbPerToken: vi.fn(),
}));

vi.mock('../router.js', () => ({
  executeBuy: vi.fn(),
  executeSell: vi.fn(),
}));

import { findBestPool, readPoolPrice } from '../pool.js';
import { executeBuy, executeSell } from '../router.js';
import type { PoolInfo } from '../pool.js';

const MEME: Address = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const WBNB_ADDR: Address = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const POOL: Address = '0xPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP' as Address;
const ACCOUNT: Address = '0x1234567890123456789012345678901234567890';
const TX_HASH: Hash = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const defaultConfig: AgentConfig = {
  autonomousMode: true,
  graduationThreshold: 75,
  takeProfitMultiple: 2.0,
  stopLossFraction: 0.3,
  pollIntervalMs: 30_000,
  defaultBuyAmountBnb: 0.01,
  defaultSlippageBps: 1500,
  defaultDeadlineSeconds: 180,
  maxPositionsOpen: 5,
};

const goodGuardian: GuardianVerdict = { isSafeToExecute: true, score: 90 };

const mockPoolInfo: PoolInfo = {
  pool: POOL,
  feeTier: 2500,
  token0: MEME,
  token1: WBNB_ADDR,
  liquidity: 10000n,
  sqrtPriceX96: 79228162514264337593543950336n,
};

function makeRequest(overrides: Partial<BuyRequest> = {}): BuyRequest {
  return {
    tokenAddress: MEME,
    amountBnb: 0.01,
    slippageBps: 1500,
    deadlineSeconds: 180,
    graduationScore: 85,
    guardian: goodGuardian,
    ...overrides,
  };
}

function makeClients(): ExecutionClients {
  const readContract = vi.fn().mockImplementation((args: Record<string, unknown>) => {
    const fn = args['functionName'] as string;
    if (fn === 'decimals') return 18;
    if (fn === 'balanceOf') return 500000000000000000n; // 0.5 tokens
    if (fn === 'allowance') return 0n;
    return 0n;
  });

  const publicClient = {
    readContract,
    waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: 'success' }),
    multicall: vi.fn(),
  } as unknown as PublicClient;

  const walletClient = {
    writeContract: vi.fn().mockResolvedValue(TX_HASH),
  } as unknown as WalletClient;

  return { publicClient, walletClient, account: ACCOUNT };
}

describe('ExecutionAgent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(findBestPool).mockResolvedValue(mockPoolInfo);
    vi.mocked(readPoolPrice).mockResolvedValue(0.001); // 0.001 BNB per meme
    vi.mocked(executeBuy).mockResolvedValue({ txHash: TX_HASH, amountOut: 10000000000000000000n }); // 10 tokens
    vi.mocked(executeSell).mockResolvedValue({ txHash: TX_HASH, amountOut: 20000000000000000n }); // 0.02 BNB
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('autonomousMode: false → blocked_autonomous_off, executeBuy never called', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const config = { ...defaultConfig, autonomousMode: false };
    const agent = new ExecutionAgent({ clients, positions, config });

    const blockedEvents: unknown[] = [];
    agent.on('execution_blocked', (e) => blockedEvents.push(e));

    const result = await agent.buy(makeRequest());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.decision.kind).toBe('blocked_autonomous_off');
    }
    expect(executeBuy).not.toHaveBeenCalled();
    expect(blockedEvents).toHaveLength(1);

    await agent.stop();
  });

  it('graduationScore: 60 with threshold 75 → blocked_low_score', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    const result = await agent.buy(makeRequest({ graduationScore: 60 }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.decision.kind).toBe('blocked_low_score');
    }
    expect(executeBuy).not.toHaveBeenCalled();

    await agent.stop();
  });

  it('guardian.isSafeToExecute: false → blocked_unsafe', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    const result = await agent.buy(makeRequest({
      guardian: { isSafeToExecute: false, score: 20, reason: 'high risk' },
    }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.decision.kind).toBe('blocked_unsafe');
    }
    expect(executeBuy).not.toHaveBeenCalled();

    await agent.stop();
  });

  it('findBestPool returns null → blocked_no_pool', async () => {
    vi.mocked(findBestPool).mockResolvedValue(null);

    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    const result = await agent.buy(makeRequest());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.decision.kind).toBe('blocked_no_pool');
    }
    expect(executeBuy).not.toHaveBeenCalled();

    await agent.stop();
  });

  it('happy path: all gates pass → ok: true, position_opened emitted, added to PositionManager', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    const openedEvents: Position[] = [];
    agent.on('position_opened', (p) => openedEvents.push(p));

    const result = await agent.buy(makeRequest());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.position.status).toBe('open');
      expect(result.position.tokenAddress).toBe(MEME);
    }
    expect(openedEvents).toHaveLength(1);
    expect(positions.has(MEME)).toBe(true);

    await agent.stop();
  });

  it('happy path → poll tick where price >= takeProfitBnb → closes with closed_tp', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const config = { ...defaultConfig, pollIntervalMs: 1000 };
    const agent = new ExecutionAgent({ clients, positions, config });

    const closedEvents: Position[] = [];
    agent.on('position_closed', (p) => closedEvents.push(p));

    await agent.buy(makeRequest());

    // After buy, entry price = 0.01 / (10 / 1) = 0.001. TP = 0.002
    // Mock readPoolPrice to return TP-hitting price
    vi.mocked(readPoolPrice).mockResolvedValue(0.003);

    await vi.advanceTimersByTimeAsync(1500);

    expect(closedEvents).toHaveLength(1);
    expect(closedEvents[0].status).toBe('closed_tp');
    expect(executeSell).toHaveBeenCalledTimes(1);

    await agent.stop();
  });

  it('happy path → poll tick where price <= stopLossBnb → closes with closed_sl', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const config = { ...defaultConfig, pollIntervalMs: 1000 };
    const agent = new ExecutionAgent({ clients, positions, config });

    const closedEvents: Position[] = [];
    agent.on('position_closed', (p) => closedEvents.push(p));

    await agent.buy(makeRequest());

    // SL = 0.001 * (1 - 0.3) = 0.0007
    vi.mocked(readPoolPrice).mockResolvedValue(0.0005);

    await vi.advanceTimersByTimeAsync(1500);

    expect(closedEvents).toHaveLength(1);
    expect(closedEvents[0].status).toBe('closed_sl');

    await agent.stop();
  });

  it('poll tick where readPoolPrice returns 0 → no sell, no status change', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const config = { ...defaultConfig, pollIntervalMs: 1000 };
    const agent = new ExecutionAgent({ clients, positions, config });

    await agent.buy(makeRequest());

    vi.mocked(readPoolPrice).mockResolvedValue(0);

    await vi.advanceTimersByTimeAsync(1500);

    expect(executeSell).not.toHaveBeenCalled();
    expect(positions.get(MEME)?.status).toBe('open');

    await agent.stop();
  });

  it('executeBuy throws → ok: false, error emitted, no position opened', async () => {
    vi.mocked(executeBuy).mockRejectedValue(new Error('buy: writeContract failed: insufficient funds'));

    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    const errorEvents: unknown[] = [];
    agent.on('error', (e) => errorEvents.push(e));

    const result = await agent.buy(makeRequest());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.decision.kind).toBe('blocked_other');
    }
    expect(errorEvents).toHaveLength(1);
    expect(positions.has(MEME)).toBe(false);

    await agent.stop();
  });

  it('stop() clears all intervals — no further position_poll events after stop', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const config = { ...defaultConfig, pollIntervalMs: 1000 };
    const agent = new ExecutionAgent({ clients, positions, config });

    const pollEvents: unknown[] = [];
    agent.on('position_poll', () => pollEvents.push(1));

    await agent.buy(makeRequest());

    // Advance to get one poll tick
    await vi.advanceTimersByTimeAsync(1500);
    const pollCountBefore = pollEvents.length;

    await agent.stop();

    // Advance again — no more poll events should fire
    await vi.advanceTimersByTimeAsync(3000);
    expect(pollEvents.length).toBe(pollCountBefore);
  });

  it('updateConfig: autonomousMode toggled mid-flight blocks subsequent buys', async () => {
    const clients = makeClients();
    const positions = new PositionManager();
    const agent = new ExecutionAgent({ clients, positions, config: defaultConfig });

    // First buy succeeds
    const result1 = await agent.buy(makeRequest());
    expect(result1.ok).toBe(true);

    // Toggle autonomous off
    agent.updateConfig({ autonomousMode: false });

    // Second buy is blocked
    const result2 = await agent.buy(makeRequest({
      tokenAddress: '0x0000000000000000000000000000000000000002' as Address,
    }));
    expect(result2.ok).toBe(false);
    if (!result2.ok) {
      expect(result2.decision.kind).toBe('blocked_autonomous_off');
    }

    await agent.stop();
  });
});
