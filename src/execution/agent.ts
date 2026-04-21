import { EventEmitter } from 'node:events';
import { formatEther } from 'viem';
import type { Address } from 'viem';
import type {
  AgentConfig, AgentEventMap, BuyRequest, ExecutionResult, Position, PositionStatus,
} from './types.js';
import type { ExecutionClients } from './wallet.js';
import type { PositionManager } from './positionManager.js';
import type { PoolInfo } from './pool.js';
import { findBestPool, readPoolPrice } from './pool.js';
import { executeBuy, executeSell } from './router.js';
import { ERC20_ABI } from './abi/erc20.js';

export interface ExecutionAgentOptions {
  clients: ExecutionClients;
  positions: PositionManager;
  config: AgentConfig;
}

/**
 * Orchestrates the triple-gate → buy → TP/SL loop.
 * Emits typed events for lifecycle monitoring.
 */
export class ExecutionAgent extends EventEmitter<AgentEventMap> {
  private clients: ExecutionClients;
  private positions: PositionManager;
  private config: AgentConfig;
  private pollIntervals: Map<string, ReturnType<typeof setInterval>> = new Map();

  constructor(opts: ExecutionAgentOptions) {
    super();
    this.clients = opts.clients;
    this.positions = opts.positions;
    this.config = opts.config;
  }

  async buy(req: BuyRequest): Promise<ExecutionResult> {
    // Gate 1: Autonomous mode
    if (!this.config.autonomousMode) {
      const decision = { kind: 'blocked_autonomous_off' as const };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Gate 2: Graduation score
    if (req.graduationScore < this.config.graduationThreshold) {
      const decision = {
        kind: 'blocked_low_score' as const,
        score: req.graduationScore,
        threshold: this.config.graduationThreshold,
      };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Gate 3: Guardian verdict
    if (!req.guardian.isSafeToExecute) {
      const decision = {
        kind: 'blocked_unsafe' as const,
        reason: req.guardian.reason ?? 'guardian_blocked',
      };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Pool discovery
    let pool: PoolInfo | null;
    try {
      pool = await findBestPool(this.clients.publicClient, req.tokenAddress);
    } catch {
      const decision = { kind: 'blocked_no_pool' as const };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    if (!pool) {
      const decision = { kind: 'blocked_no_pool' as const };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    if (pool.liquidity === 0n) {
      const decision = { kind: 'blocked_dead_pool' as const };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Read token decimals
    let decimals: number;
    try {
      decimals = await this.clients.publicClient.readContract({
        address: req.tokenAddress,
        abi: ERC20_ABI,
        functionName: 'decimals',
      });
    } catch {
      const decision = { kind: 'blocked_other' as const, reason: 'failed to read decimals' };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Read entry price
    const entryPriceBnb = await readPoolPrice(
      this.clients.publicClient,
      pool,
      req.tokenAddress,
      decimals,
    );

    if (entryPriceBnb <= 0) {
      const decision = { kind: 'blocked_other' as const, reason: 'zero entry price' };
      this.emit('execution_blocked', { tokenAddress: req.tokenAddress, decision });
      return { ok: false, decision };
    }

    // Compute amountOutMin with slippage
    const expectedTokens = req.amountBnb / entryPriceBnb;
    const slippageMultiplier = 1 - req.slippageBps / 10000;
    const expectedTokensAfterSlippage = expectedTokens * slippageMultiplier;
    const amountOutMin = BigInt(Math.floor(expectedTokensAfterSlippage * 10 ** decimals));

    // Execute buy
    let txHash: `0x${string}`;
    let amountOut: bigint;
    try {
      const result = await executeBuy(
        this.clients.publicClient,
        this.clients.walletClient,
        {
          tokenOut: req.tokenAddress,
          feeTier: pool.feeTier,
          amountInBnb: req.amountBnb,
          amountOutMin,
          deadlineSeconds: req.deadlineSeconds,
          recipient: this.clients.account,
        },
      );
      txHash = result.txHash;
      amountOut = result.amountOut;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.emit('error', { stage: 'buy', message, tokenAddress: req.tokenAddress });
      return { ok: false, decision: { kind: 'blocked_other', reason: message } };
    }

    // Compute actual entry price from filled amounts
    const actualEntryPrice = amountOut > 0n
      ? req.amountBnb / (Number(amountOut) / 10 ** decimals)
      : entryPriceBnb;

    const position: Position = {
      tokenAddress: req.tokenAddress,
      poolAddress: pool.pool,
      feeTier: pool.feeTier,
      entryPriceBnb: actualEntryPrice,
      amountTokens: amountOut,
      takeProfitBnb: actualEntryPrice * this.config.takeProfitMultiple,
      stopLossBnb: actualEntryPrice * (1 - this.config.stopLossFraction),
      openedAt: Date.now(),
      buyTxHash: txHash,
      status: 'open',
    };

    // Register position
    try {
      this.positions.open(position);
    } catch {
      // Max positions exceeded. The bought tokens are stuck until manual intervention.
      // This is a known limitation for this phase.
      this.emit('error', { stage: 'position_open', message: 'max_positions', tokenAddress: req.tokenAddress });
      return { ok: false, decision: { kind: 'blocked_other', reason: 'max_positions' } };
    }

    // Start TP/SL polling
    this.startPollLoop(req.tokenAddress, pool, decimals);

    this.emit('position_opened', position);
    return { ok: true, position };
  }

  private startPollLoop(tokenAddress: Address, pool: PoolInfo, decimals: number): void {
    if (this.pollIntervals.has(tokenAddress.toLowerCase())) { clearInterval(this.pollIntervals.get(tokenAddress.toLowerCase())); }
    const key = tokenAddress.toLowerCase();
    const intervalId = setInterval(() => {
      // Fire-and-forget the async poll; errors are caught inside
      void this.pollTick(tokenAddress, pool, decimals);
    }, this.config.pollIntervalMs);

    this.pollIntervals.set(key, intervalId);
  }

  private async pollTick(tokenAddress: Address, pool: PoolInfo, decimals: number): Promise<void> {
    const position = this.positions.get(tokenAddress);
    if (!position || position.status !== 'open') {
      this.clearPollInterval(tokenAddress);
      return;
    }

    let price: number;
    try {
      price = await readPoolPrice(this.clients.publicClient, pool, tokenAddress, decimals);
    } catch {
      this.emit('error', { stage: 'poll', message: 'failed to read price', tokenAddress });
      return;
    }

    this.emit('position_poll', position, { currentPriceBnb: price });

    if (price === 0) {
      // Unreadable tick — skip
      return;
    }

    if (price >= position.takeProfitBnb) {
      await this.closePosition(tokenAddress, 'closed_tp', pool, decimals, price);
    } else if (price <= position.stopLossBnb) {
      await this.closePosition(tokenAddress, 'closed_sl', pool, decimals, price);
    }
  }

  private async closePosition(
    tokenAddress: Address,
    reason: 'closed_tp' | 'closed_sl',
    pool: PoolInfo,
    decimals: number,
    currentPrice: number,
  ): Promise<void> {
    this.clearPollInterval(tokenAddress);

    const position = this.positions.get(tokenAddress);
    if (!position) return;

    // Read actual token balance
    let balance: bigint;
    try {
      balance = await this.clients.publicClient.readContract({
        address: tokenAddress,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [this.clients.account],
      });
    } catch {
      balance = position.amountTokens;
    }

    // Compute minimum BNB output with slippage
    const expectedBnb = currentPrice * Number(balance) / 10 ** decimals;
    const slippageMultiplier = 1 - this.config.defaultSlippageBps / 10000;
    const minBnbOut = expectedBnb * slippageMultiplier;
    const amountOutMinBnb = minBnbOut > 0 ? BigInt(Math.floor(minBnbOut * 10 ** 18)) : 0n;

    try {
      const sellResult = await executeSell(
        this.clients.publicClient,
        this.clients.walletClient,
        {
          tokenIn: tokenAddress,
          feeTier: pool.feeTier,
          amountInTokens: balance,
          amountOutMinBnb,
          deadlineSeconds: this.config.defaultDeadlineSeconds,
          recipient: this.clients.account,
        },
      );

      const amountOutBnb = Number(formatEther(sellResult.amountOut));
      const amountInBnb = position.entryPriceBnb * Number(position.amountTokens) / 10 ** decimals;
      const exitPriceBnb = Number(balance) > 0
        ? amountOutBnb / (Number(balance) / 10 ** decimals)
        : currentPrice;

      const closed = this.positions.close(tokenAddress, {
        status: reason,
        closedAt: Date.now(),
        sellTxHash: sellResult.txHash,
        exitPriceBnb,
        realizedPnlBnb: amountOutBnb - amountInBnb,
      });

      if (closed) {
        this.emit('position_closed', closed);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.emit('error', { stage: 'sell', message, tokenAddress });

      const failed = this.positions.close(tokenAddress, {
        status: 'failed',
        closedAt: Date.now(),
      });

      if (failed) {
        this.emit('position_closed', failed);
      }
    }
  }

  private clearPollInterval(tokenAddress: Address): void {
    const key = tokenAddress.toLowerCase();
    const intervalId = this.pollIntervals.get(key);
    if (intervalId) {
      clearInterval(intervalId);
      this.pollIntervals.delete(key);
    }
  }

  async stop(): Promise<void> {
    // Clear all polling intervals — do NOT auto-close positions
    for (const [key, intervalId] of this.pollIntervals.entries()) {
      clearInterval(intervalId);
    }
    this.pollIntervals.clear();
    this.removeAllListeners();
  }

  /**
   * Merge a partial config update into the agent's live config.
   * Called by the orchestrator when RuntimeConfigStore changes.
   */
  updateConfig(patch: Partial<AgentConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  getOpenPositions(): readonly Position[] {
    return this.positions.listOpen();
  }
}
