'use client';

import { useApi } from '@/lib/useApi';
import { getHealth } from '@/lib/api';

export function StatusBar({ connected }: { connected: boolean }) {
  const { data } = useApi(() => getHealth(), []);

  return (
    <div className="flex items-center justify-between px-4 py-2 text-xs border-b border-border">
      <div className="flex items-center gap-2">
        <span className={`inline-block h-2 w-2 rounded-full ${connected ? 'bg-success' : 'bg-danger'}`} />
        <span className="font-semibold tracking-wider">CURVESNIPER</span>
        <span className="text-muted">· BNB Chain</span>
      </div>
      <div className="flex items-center gap-4 text-muted tabular-nums">
        {data && (
          <>
            <span>tracked:{data.stats.tokensTracked}</span>
            <span>scored:{data.stats.tokensScored}</span>
            <span>open:{data.stats.positionsOpen}</span>
            <span>bought:{data.stats.buysSucceeded}</span>
          </>
        )}
      </div>
    </div>
  );
}
