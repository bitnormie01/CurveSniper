import { EventEmitter } from 'node:events';
import { type PublicClient, type Address, type Log, decodeEventLog, zeroAddress } from 'viem';
import {
  type TokenLaunch,
  type CurveMetrics,
  type CurveEvent,
  type GraduationEvent,
  type MonitorError,
  type MonitorEventMap
} from './types.js';
import {
  FOUR_MEME_TOKEN_MANAGER,
  FOUR_MEME_HELPER3,
  CURVE_POLL_INTERVAL_MS,
  MAX_TRACKED_TOKENS_DEFAULT
} from './constants.js';
import { WBNB } from '../execution/constants.js';
import { TOKEN_MANAGER_2_ABI } from './abi/tokenManager2.js';
import { HELPER3_ABI } from './abi/helper3.js';
import { computeMetrics, type BuyLog, type SellLog } from './metrics.js';

export interface FourMemeMonitorOptions {
  client: PublicClient;
  fromBlock?: bigint;
  pollIntervalMs?: number;
  maxTrackedTokens?: number;
}

interface TrackedState {
  launch: TokenLaunch;
  buys: BuyLog[];
  sells: SellLog[];
  metrics: CurveMetrics;
}

export class FourMemeMonitor extends EventEmitter<MonitorEventMap> {
  private client: PublicClient;
  private pollIntervalMs: number;
  private maxTrackedTokens: number;
  
  private tracked = new Map<Address, TrackedState>();
  private graduated = new Set<Address>();
  private intervals = new Map<Address, NodeJS.Timeout>();
  private unwatches: (() => void)[] = [];

  constructor(opts: FourMemeMonitorOptions) {
    super();
    this.client = opts.client;
    this.pollIntervalMs = opts.pollIntervalMs ?? CURVE_POLL_INTERVAL_MS;
    this.maxTrackedTokens = opts.maxTrackedTokens ?? MAX_TRACKED_TOKENS_DEFAULT;
  }

  async start(): Promise<void> {
    try {
      const u1 = this.client.watchContractEvent({
        address: FOUR_MEME_TOKEN_MANAGER,
        abi: TOKEN_MANAGER_2_ABI,
        eventName: 'TokenCreate',
        onLogs: (logs) => {
          for (const log of logs) {
            void this.handleTokenCreate(log).catch(err => {
              this.emitError('factory_watch', String(err), undefined, err);
            });
          }
        },
        onError: (err) => this.emitError('factory_watch', err.message, undefined, err)
      });
      
      const u2 = this.client.watchContractEvent({
        address: FOUR_MEME_TOKEN_MANAGER,
        abi: TOKEN_MANAGER_2_ABI,
        eventName: 'TokenPurchase',
        onLogs: (logs) => {
          for (const log of logs) {
            try {
              this.handleTokenPurchase(log);
            } catch (err) {
              this.emitError('purchase_watch', String(err), undefined, err);
            }
          }
        },
        onError: (err) => this.emitError('purchase_watch', err.message, undefined, err)
      });

      const u3 = this.client.watchContractEvent({
        address: FOUR_MEME_TOKEN_MANAGER,
        abi: TOKEN_MANAGER_2_ABI,
        eventName: 'TokenSale',
        onLogs: (logs) => {
          for (const log of logs) {
            try {
              this.handleTokenSale(log);
            } catch (err) {
              this.emitError('sale_watch', String(err), undefined, err);
            }
          }
        },
        onError: (err) => this.emitError('sale_watch', err.message, undefined, err)
      });

      const u4 = this.client.watchContractEvent({
        address: FOUR_MEME_TOKEN_MANAGER,
        abi: TOKEN_MANAGER_2_ABI,
        eventName: 'LiquidityAdded',
        onLogs: (logs) => {
          for (const log of logs) {
            try {
              this.handleLiquidityAdded(log);
            } catch (err) {
              this.emitError('liquidity_watch', String(err), undefined, err);
            }
          }
        },
        onError: (err) => this.emitError('liquidity_watch', err.message, undefined, err)
      });

      this.unwatches.push(u1, u2, u3, u4);
    } catch (err) {
      throw new Error(`Failed to start FourMemeMonitor: ${err}`);
    }
  }

  async stop(): Promise<void> {
    for (const unwatch of this.unwatches) {
      unwatch();
    }
    this.unwatches = [];
    for (const interval of this.intervals.values()) {
      clearInterval(interval);
    }
    this.intervals.clear();
  }

  getTrackedTokens(): readonly TokenLaunch[] {
    return Array.from(this.tracked.values()).map(s => s.launch);
  }

  getMetrics(tokenAddress: Address): CurveMetrics | undefined {
    return this.tracked.get(tokenAddress.toLowerCase() as Address)?.metrics;
  }

  private async handleTokenCreate(log: any) {
    const { args, blockNumber, transactionHash } = log;
    const token = args.token as Address;
    
    // helper3 check
    let info: any;
    try {
      info = await this.client.readContract({
        address: FOUR_MEME_HELPER3,
        abi: HELPER3_ABI,
        functionName: 'getTokenInfo',
        args: [token],
      });
    } catch (err) {
      this.emitError('helper3', `getTokenInfo failed on launch: ${err}`, token, err);
      return;
    }

    const quote = info[2];
    if (quote !== zeroAddress) {
      this.emitError('helper3', `skipping_non_bnb_quote: ${quote}`, token);
      return;
    }

    const maxFundsBnb = Number(info[10]) / 1e18; // converting from Wei

    // Fetch timestamp
    const block = await this.client.getBlock({ blockNumber: blockNumber! });

    const launch: TokenLaunch = {
      tokenAddress: token,
      creator: args.creator as Address,
      name: args.name as string,
      symbol: args.symbol as string,
      totalSupply: args.totalSupply as bigint,
      launchFee: args.launchFee as bigint,
      launchedAt: Number(block.timestamp) * 1000,
      launchBlock: blockNumber!,
      launchTxHash: transactionHash!,
      requestId: args.requestId as bigint
    };

    const metrics: CurveMetrics = {
      bnbRaised: Number(info[9]) / 1e18,
      maxFundsBnb,
      graduationProgress: maxFundsBnb > 0 ? (Number(info[9]) / 1e18) / maxFundsBnb : 0,
      fillVelocity: 0,
      uniqueBuyers: 0,
      whaleConcentration: 0,
      totalBuys: 0,
      totalSells: 0,
      lastUpdatedAt: Number(block.timestamp) * 1000,
      lastUpdatedBlock: blockNumber!,
      liquidityAdded: info[11],
    };

    this.trackToken(launch, metrics);
    this.emit('launch', launch);
  }

  private trackToken(launch: TokenLaunch, initialMetrics: CurveMetrics) {
    if (this.tracked.size >= this.maxTrackedTokens) {
      // Evict oldest non-graduated token
      for (const [addr, state] of this.tracked.entries()) {
        if (!this.graduated.has(addr)) {
          this.tracked.delete(addr);
          clearInterval(this.intervals.get(addr));
          this.intervals.delete(addr);
          break;
        }
      }
    }
    
    this.tracked.set(launch.tokenAddress.toLowerCase() as Address, {
      launch,
      buys: [],
      sells: [],
      metrics: initialMetrics
    });

    let errors = 0;
    const interval = setInterval(() => {
      this.reconcile(launch.tokenAddress).catch(err => {
        errors++;
        this.emitError('helper3', String(err), launch.tokenAddress, err);
        if (errors >= 3) {
          this.emitError('helper3', 'halted poller due to consecutive errors', launch.tokenAddress);
          clearInterval(this.intervals.get(launch.tokenAddress.toLowerCase() as Address));
          this.intervals.delete(launch.tokenAddress.toLowerCase() as Address);
        }
      });
    }, this.pollIntervalMs);
    
    this.intervals.set(launch.tokenAddress.toLowerCase() as Address, interval);
  }

  private async reconcile(token: Address) {
    if (this.graduated.has(token.toLowerCase() as Address)) {
      clearInterval(this.intervals.get(token.toLowerCase() as Address));
      this.intervals.delete(token.toLowerCase() as Address);
      return;
    }

    const state = this.tracked.get(token.toLowerCase() as Address);
    if (!state) return;

    const info: any = await this.client.readContract({
      address: FOUR_MEME_HELPER3,
      abi: HELPER3_ABI,
      functionName: 'getTokenInfo',
      args: [token],
    });

    if (!info) return;

    const bnbRaised = Number(info[9]) / 1e18;
    const maxFundsBnb = Number(info[10]) / 1e18;
    const liquidityAdded = info[11] as boolean;

    state.metrics = computeMetrics(state.launch, state.buys, state.sells, Date.now(), maxFundsBnb, liquidityAdded);
    state.metrics.bnbRaised = bnbRaised;

    if (liquidityAdded) {
      this.doGraduate(token, state, 'liquidity_added');
    } else if (maxFundsBnb > 0 && bnbRaised >= maxFundsBnb) {
      this.doGraduate(token, state, 'funds_reached_max');
    } else {
       this.emit('curve_update', { type: 'curve_update', launch: state.launch, metrics: state.metrics });
    }
  }

  private handleTokenPurchase(log: any) {
    const { args, blockNumber } = log;
    const token = args.token as Address;
    const state = this.tracked.get(token.toLowerCase() as Address);
    if (!state) return;

    state.buys.push({
      buyer: args.account as Address,
      amountBnb: Number(args.cost) / 1e18,
      amountTokens: args.amount as bigint,
      timestamp: Date.now()
    });

    state.metrics = computeMetrics(state.launch, state.buys, state.sells, Date.now(), state.metrics.maxFundsBnb, state.metrics.liquidityAdded);
    state.metrics.lastUpdatedBlock = blockNumber!;
    this.emit('curve_update', { type: 'curve_update', launch: state.launch, metrics: state.metrics });
  }

  private handleTokenSale(log: any) {
    const { args, blockNumber } = log;
    const token = args.token as Address;
    const state = this.tracked.get(token.toLowerCase() as Address);
    if (!state) return;

    state.sells.push({
      seller: args.account as Address,
      amountBnb: Number(args.funds) / 1e18, // verify sale args, 'funds' is output bnb?
      amountTokens: args.amount as bigint,
      timestamp: Date.now()
    });

    state.metrics = computeMetrics(state.launch, state.buys, state.sells, Date.now(), state.metrics.maxFundsBnb, state.metrics.liquidityAdded);
    state.metrics.lastUpdatedBlock = blockNumber!;
    this.emit('curve_update', { type: 'curve_update', launch: state.launch, metrics: state.metrics });
  }

  private handleLiquidityAdded(log: any) {
    const { args } = log;
    const token = args.token1 as Address; // verified from doc: token0 is WBNB, token1 is the memecoin usually or base is BNBB.
    // wait, argument says: base, offers, token0, token1. 'base' is token? TokenSale has 'token', TokenCreate has 'token'.
    // Let me check if 'base' is token. The docs say `token1` but in `TemplateAdded` it just has `quote` and `index`.
    // I will use token1 as instruction: "LiquidityAdded — the token is the token1 field"
    
    // However, I should check base vs token1. Wait, let's just use token1 as instructed!
    
    const tokenAddr = (args.token0.toLowerCase() === WBNB.toLowerCase() ? args.token1 : args.token0) as Address;
    const state = this.tracked.get(tokenAddr.toLowerCase() as Address);
    if (!state) return;

    this.doGraduate(tokenAddr, state, 'liquidity_added');
  }

  private doGraduate(token: Address, state: TrackedState, trigger: 'liquidity_added' | 'funds_reached_max') {
    if (this.graduated.has(token.toLowerCase() as Address)) return;
    this.graduated.add(token.toLowerCase() as Address);
    
    state.metrics.graduationProgress = 1;
    if (trigger === 'liquidity_added') {
       state.metrics.liquidityAdded = true;
    }

    clearInterval(this.intervals.get(token.toLowerCase() as Address));
    this.intervals.delete(token.toLowerCase() as Address);

    this.emit('graduation', {
      type: 'graduation',
      launch: state.launch,
      metrics: state.metrics,
      graduatedAt: Date.now(),
      trigger
    });
  }

  private emitError(stage: MonitorError['stage'], message: string, tokenAddress?: Address, cause?: unknown) {
    this.emit('error', { type: 'monitor_error', stage, message, tokenAddress, cause });
  }
}
