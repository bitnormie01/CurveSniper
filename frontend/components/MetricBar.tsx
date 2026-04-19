import { clampPct } from '@/lib/format';

export function MetricBar({ value, label }: { value: number; label?: string }) {
  const pct = clampPct(value);
  const color =
    pct >= 1 ? 'bg-success' :
    pct >= 0.5 ? 'bg-accent' :
    'bg-border';
  return (
    <div className="w-full">
      <div className="h-1.5 w-full bg-border/50 rounded overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${Math.round(pct * 100)}%` }} />
      </div>
      {label && <div className="text-xs text-muted mt-1">{label}</div>}
    </div>
  );
}
