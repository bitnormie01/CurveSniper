import type {
  HealthResponse,
  Position,
  DecisionLogEntry,
  RuntimeConfig,
  TokenLaunch,
  CurveMetrics,
  GraduationScore,
} from './types';

export interface CurveSnapshot {
  launch: TokenLaunch;
  metrics: CurveMetrics;
  score?: GraduationScore;
}

async function jsonFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${input} ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export function getHealth(): Promise<HealthResponse> {
  return jsonFetch('/api/health');
}

export function getCurves(): Promise<{ curves: CurveSnapshot[] }> {
  return jsonFetch('/api/curves');
}

export function getPositions(status: 'open' | 'all' = 'all'): Promise<{ positions: Position[] }> {
  return jsonFetch(`/api/positions?status=${status}`);
}

export function getDecisions(limit = 50): Promise<{ decisions: DecisionLogEntry[] }> {
  return jsonFetch(`/api/decisions?limit=${limit}`);
}

export function postConfig(patch: Partial<RuntimeConfig>): Promise<RuntimeConfig> {
  return jsonFetch('/api/config', { method: 'POST', body: JSON.stringify(patch) });
}
