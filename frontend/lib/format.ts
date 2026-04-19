export function shortAddr(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatBnb(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)} BNB`;
}

export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(decimals)}%`;
}

export function formatRelativeTime(unixMs: number, nowMs: number = Date.now()): string {
  const diff = Math.max(0, nowMs - unixMs);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}

export function scoreColor(score: number): 'red' | 'yellow' | 'green' {
  if (score < 50) return 'red';
  if (score < 75) return 'yellow';
  return 'green';
}

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
