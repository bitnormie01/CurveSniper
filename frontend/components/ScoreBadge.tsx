import { scoreColor } from '@/lib/format';

const RING: Record<'red' | 'yellow' | 'green', string> = {
  red:    'bg-danger/15  text-danger  border-danger/40',
  yellow: 'bg-warn/15    text-warn    border-warn/40',
  green:  'bg-success/15 text-success border-success/40',
};

export function ScoreBadge({ score }: { score: number | undefined }) {
  if (score === undefined) {
    return <span className="inline-block px-2 py-0.5 rounded border border-border text-muted text-xs">—</span>;
  }
  const color = scoreColor(score);
  return (
    <span className={`inline-block px-2 py-0.5 rounded border text-xs tabular-nums ${RING[color]}`}>
      {Math.round(score)}
    </span>
  );
}
