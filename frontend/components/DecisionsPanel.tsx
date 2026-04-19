'use client';

import type { DecisionLogEntry } from '@/lib/types';
import { formatRelativeTime, shortAddr } from '@/lib/format';

const ACTION_STYLES: Record<string, string> = {
  SCORED:                   'text-muted',
  SKIPPED_LOW_SCORE:        'text-warn',
  GUARDIAN_CHECKED:         'text-muted',
  BLOCKED_UNSAFE:           'text-danger',
  BLOCKED_AUTONOMOUS_OFF:   'text-warn',
  BOUGHT:                   'text-success',
  BUY_FAILED:               'text-danger',
  POSITION_CLOSED_TP:       'text-success',
  POSITION_CLOSED_SL:       'text-danger',
  POSITION_CLOSED_FAILED:   'text-danger',
  ERROR:                    'text-danger',
};

export function DecisionsPanel({ decisions }: { decisions: DecisionLogEntry[] }) {
  return (
    <section className="bg-panel border border-border rounded-lg overflow-hidden">
      <header className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">DECISION LOG</h2>
        <span className="text-xs text-muted">{decisions.length}</span>
      </header>
      <div className="max-h-[420px] overflow-y-auto scroll-thin">
        {decisions.length === 0 && (
          <div className="px-4 py-8 text-center text-muted text-xs">No decisions yet.</div>
        )}
        {decisions.map((d) => (
          <div key={d.id} className="px-4 py-2 border-b border-border/50 last:border-0 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className={`font-semibold ${ACTION_STYLES[d.action] ?? 'text-muted'}`}>
                {d.action}
              </span>
              <span className="text-muted tabular-nums">{formatRelativeTime(d.timestamp)}</span>
            </div>
            <div className="text-muted mt-0.5 flex items-center gap-2 flex-wrap">
              <span title={d.tokenAddress}>{d.tokenSymbol ? `${d.tokenSymbol} ` : ''}{shortAddr(d.tokenAddress)}</span>
              {d.graduationScore !== undefined && <span>grad:{Math.round(d.graduationScore)}</span>}
              {d.guardianScore   !== undefined && <span>guard:{Math.round(d.guardianScore)}</span>}
              {d.reason && <span className="truncate max-w-[240px]" title={d.reason}>{d.reason}</span>}
              {d.txHash && (
                <a
                  className="text-accent hover:underline"
                  href={`https://bscscan.com/tx/${d.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  tx
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
