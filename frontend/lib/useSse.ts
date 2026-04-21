'use client';

import { useEffect, useReducer, useRef } from 'react';
import type {
  StreamEvent, TokenLaunch, CurveMetrics, GraduationScore,
  GuardianVerdict, Position, DecisionLogEntry, RuntimeConfig, Address,
} from './types';

interface State {
  connected: boolean;
  lastError?: string;
  curves: Map<Address, { launch: TokenLaunch; metrics: CurveMetrics }>;
  scores: Map<Address, GraduationScore>;
  verdicts: Map<Address, GuardianVerdict>;
  positions: Map<Address, Position>;
  positionPrices: Map<Address, number>;
  decisions: DecisionLogEntry[];
  config?: RuntimeConfig;
}

type Action =
  | { type: 'connected' }
  | { type: 'error'; message: string }
  | { type: 'event'; event: StreamEvent }
  | { type: 'reset' };

const DECISION_CAP = 200;
const MAX_CURVES = 100;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'connected':
      return { ...state, connected: true, lastError: undefined };
    case 'error':
      return { ...state, connected: false, lastError: action.message };
    case 'reset':
      return initial();
    case 'event': {
      const e = action.event;
      switch (e.kind) {
        case 'curve_update':
        case 'graduation': {
          const curves = new Map(state.curves);
          curves.set(e.launch.tokenAddress.toLowerCase() as unknown as Address, { launch: e.launch, metrics: e.metrics });
          // Cap map size; drop oldest by launchedAt.
          if (curves.size > MAX_CURVES) {
            const oldest = [...curves.values()].sort((a, b) => a.launch.launchedAt - b.launch.launchedAt)[0];
            if (oldest) curves.delete(oldest.launch.tokenAddress.toLowerCase() as unknown as Address);
          }
          return { ...state, curves };
        }
        case 'score': {
          const scores = new Map(state.scores);
          scores.set(e.tokenAddress.toLowerCase() as unknown as Address, e.score);
          return { ...state, scores };
        }
        case 'guardian': {
          const verdicts = new Map(state.verdicts);
          verdicts.set(e.tokenAddress.toLowerCase() as unknown as Address, e.verdict);
          return { ...state, verdicts };
        }
        case 'position_opened':
        case 'position_closed': {
          const positions = new Map(state.positions);
          positions.set(e.position.tokenAddress.toLowerCase() as unknown as Address, e.position);
          return { ...state, positions };
        }
        case 'position_poll': {
          const positions = new Map(state.positions);
          positions.set(e.position.tokenAddress.toLowerCase() as unknown as Address, e.position);
          const positionPrices = new Map(state.positionPrices);
          positionPrices.set(e.position.tokenAddress.toLowerCase() as unknown as Address, e.currentPriceBnb);
          return { ...state, positions, positionPrices };
        }
        case 'decision': {
          const exists = state.decisions.some(d => d.id === e.entry.id);
          if (exists) return state;
          const decisions = [e.entry, ...state.decisions].slice(0, DECISION_CAP);
          return { ...state, decisions };
        }
        case 'config_changed':
          return { ...state, config: e.config };
        case 'error':
          return { ...state, lastError: `${e.stage}: ${e.message}` };
        default: {
          const _exhaustive: never = e;
          void _exhaustive;
          return state;
        }
      }
    }
  }
}

function initial(): State {
  return {
    connected: false,
    curves: new Map(),
    scores: new Map(),
    verdicts: new Map(),
    positions: new Map(),
    positionPrices: new Map(),
    decisions: [],
  };
}

export function useSse(url = '/api/stream') {
  const [state, dispatch] = useReducer(reducer, undefined, initial);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const es = new EventSource(url);
    esRef.current = es;

    es.onopen = () => dispatch({ type: 'connected' });
    es.onerror = () => dispatch({ type: 'error', message: 'SSE connection error' });
    es.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data as string) as StreamEvent;
        dispatch({ type: 'event', event });
      } catch {
        // Ignore malformed frames; do not tear down the connection.
      }
    };
    // Also listen for named events (the backend uses `event: <kind>`).
    const kinds: StreamEvent['kind'][] = [
      'curve_update', 'graduation', 'score', 'guardian', 'decision',
      'position_opened', 'position_closed', 'position_poll',
      'config_changed', 'error',
    ];
    const namedListeners = kinds.map((k) => {
      const fn = (msg: MessageEvent) => {
        try {
          const event = JSON.parse(msg.data as string) as StreamEvent;
          dispatch({ type: 'event', event });
        } catch { /* ignore */ }
      };
      es.addEventListener(k, fn);
      return [k, fn] as const;
    });

    return () => {
      for (const [k, fn] of namedListeners) es.removeEventListener(k, fn);
      es.close();
      esRef.current = null;
    };
  }, [url]);

  return state;
}
