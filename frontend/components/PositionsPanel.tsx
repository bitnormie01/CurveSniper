'use client';

import type { Address, Position } from '@/lib/types';
import { formatBnb, formatPct, formatRelativeTime, shortAddr } from '@/lib/format';

interface Props {
  positions: Position[];
  livePrices: Map<Address, number>;
}

export function PositionsPanel({ positions, livePrices }: Props) {
  const open = positions.filter((p) => p.status === 'open');
  const closed = positions.filter((p) => p.status !== 'open').slice(0, 10);

  function pnlFor(p: Position, currentPrice: number | undefined): number | undefined {
    if (p.status !== 'open') return p.realizedPnlBnb;
    if (!currentPrice || !p.entryPriceBnb) return undefined;
    return (currentPrice - p.entryPriceBnb) / p.entryPriceBnb;
  }

  return (
    <section className="bg-panel border border-border rounded-lg overflow-hidden">
      <header className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">POSITIONS</h2>
        <span className="text-xs text-muted">{open.length} open · {closed.length} recent</span>
      </header>
      <div className="max-h-[420px] overflow-y-auto scroll-thin divide-y divide-border/50">
        {open.length === 0 && closed.length === 0 && (
          <div className="px-4 py-8 text-center text-muted text-xs">No positions.</div>
        )}
        {[...open, ...closed].map((p) => {
          const price = livePrices.get(p.tokenAddress);
          const pnl = pnlFor(p, price);
          const pnlColor =
            pnl === undefined ? 'text-muted' :
            pnl > 0 ? 'text-success' :
            pnl < 0 ? 'text-danger' : 'text-muted';
          return (
            <div key={`${p.tokenAddress}-${p.openedAt}`} className="px-4 py-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="truncate" title={p.tokenAddress}>{shortAddr(p.tokenAddress)}</span>
                <span className={`font-semibold ${
                  p.status === 'open' ? 'text-accent' :
                  p.status === 'closed_tp' ? 'text-success' :
                  p.status === 'closed_sl' || p.status === 'failed' ? 'text-danger' :
                  'text-muted'
                }`}>
                  {p.status.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 mt-1 text-muted tabular-nums">
                <span>entry: {formatBnb(p.entryPriceBnb, 8)}</span>
                <span>now:   {price !== undefined ? formatBnb(price, 8) : '—'}</span>
                <span>tp:    {formatBnb(p.takeProfitBnb, 8)}</span>
                <span>sl:    {formatBnb(p.stopLossBnb, 8)}</span>
                <span className={pnlColor}>
                  pnl:   {pnl !== undefined ? formatPct(pnl) : '—'}
                </span>
                <span>{formatRelativeTime(p.openedAt)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
