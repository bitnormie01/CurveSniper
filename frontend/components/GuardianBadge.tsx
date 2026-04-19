import type { GuardianVerdict } from '@/lib/types';

export function GuardianBadge({ verdict }: { verdict: GuardianVerdict | undefined }) {
  if (!verdict) {
    return <span className="inline-block px-2 py-0.5 rounded border border-border text-muted text-xs">PENDING</span>;
  }
  const safe = verdict.isSafeToExecute;
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded border text-xs ${
        safe
          ? 'bg-success/15 text-success border-success/40'
          : 'bg-danger/15 text-danger border-danger/40'
      }`}
      title={verdict.reason ?? ''}
    >
      {safe ? 'SAFE' : 'BLOCKED'}
    </span>
  );
}
