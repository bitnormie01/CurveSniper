'use client';

import type { Address, TokenLaunch, CurveMetrics, GraduationScore, GuardianVerdict } from '@/lib/types';
import { formatBnb, formatRelativeTime, shortAddr } from '@/lib/format';
import { ScoreBadge } from './ScoreBadge';
import { GuardianBadge } from './GuardianBadge';
import { MetricBar } from './MetricBar';

interface Row {
  launch: TokenLaunch;
  metrics: CurveMetrics;
  score?: GraduationScore;
}

interface Props {
  rows: Row[];
  scores: Map<Address, GraduationScore>;
  verdicts: Map<Address, GuardianVerdict>;
}

export function CurvesPanel({ rows, scores, verdicts }: Props) {
  const sorted = [...rows].sort((a, b) => b.launch.launchedAt - a.launch.launchedAt);

  return (
    <section className="bg-panel border border-border rounded-lg overflow-hidden">
      <header className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">LIVE CURVES</h2>
        <span className="text-xs text-muted">{sorted.length} tracked</span>
      </header>
      <div className="max-h-[420px] overflow-y-auto scroll-thin">
        {sorted.length === 0 && (
          <div className="px-4 py-8 text-center text-muted text-xs">Waiting for launches…</div>
        )}
        {sorted.map(({ launch, metrics, score: initialScore }) => {
          const progress = metrics.graduationProgress;
          const score = scores.get(launch.tokenAddress.toLowerCase() as Address)?.graduationScore ?? initialScore?.graduationScore;
          const verdict = verdicts.get(launch.tokenAddress.toLowerCase() as Address);
          return (
            <div key={launch.tokenAddress} className="px-4 py-3 border-b border-border/50 last:border-0">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold truncate">{launch.symbol || '?'}</span>
                  <span className="text-muted text-xs truncate" title={launch.tokenAddress}>
                    {shortAddr(launch.tokenAddress)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <ScoreBadge score={score} />
                  <GuardianBadge verdict={verdict} />
                </div>
              </div>
              <MetricBar value={progress} />
              <div className="flex items-center justify-between mt-1 text-xs text-muted tabular-nums">
                <span>{formatBnb(metrics.bnbRaised)} / {formatBnb(metrics.maxFundsBnb)}</span>
                <span>{metrics.fillVelocity.toFixed(3)} BNB/min</span>
                <span>{formatRelativeTime(launch.launchedAt)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
