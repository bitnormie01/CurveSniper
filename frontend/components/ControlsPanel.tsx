'use client';

import { useEffect, useState } from 'react';
import { postConfig } from '@/lib/api';
import type { RuntimeConfig } from '@/lib/types';

interface Props {
  config: RuntimeConfig | undefined;
}

export function ControlsPanel({ config }: Props) {
  const [autonomous, setAutonomous] = useState<boolean>(false);
  const [buyAmount, setBuyAmount] = useState<string>('0.01');
  const [threshold, setThreshold] = useState<string>('75');
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Hydrate from backend config when it arrives (or changes from elsewhere).
  useEffect(() => {
    if (!config) return;
    setAutonomous(config.autonomousMode);
    setBuyAmount(config.buyAmountBnb.toString());
    setThreshold(config.graduationThreshold.toString());
  }, [config]);

  async function save(patch: Partial<RuntimeConfig>) {
    setStatus('saving');
    setErrorMsg('');
    try {
      await postConfig(patch);
      setStatus('idle');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'save failed');
    }
  }

  async function onToggle() {
    const next = !autonomous;
    setAutonomous(next);
    await save({ autonomousMode: next });
  }

  async function onBuyAmountBlur() {
    const n = Number(buyAmount);
    if (!Number.isFinite(n) || n <= 0 || n >= 10) {
      setStatus('error');
      setErrorMsg('buyAmountBnb must be > 0 and < 10');
      return;
    }
    await save({ buyAmountBnb: n });
  }

  async function onThresholdBlur() {
    const n = Number(threshold);
    if (!Number.isInteger(n) || n < 0 || n > 100) {
      setStatus('error');
      setErrorMsg('graduationThreshold must be an integer 0..100');
      return;
    }
    await save({ graduationThreshold: n });
  }

  return (
    <section className="bg-panel border border-border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide">CONTROLS</h2>
        {status === 'saving' && <span className="text-xs text-muted">saving…</span>}
        {status === 'error'  && <span className="text-xs text-danger">{errorMsg}</span>}
      </div>

      <label className="flex items-center justify-between gap-4">
        <span className="text-xs">
          <span className="block font-semibold">AUTONOMOUS MODE</span>
          <span className="text-muted">
            {autonomous ? 'Agent will execute buys.' : 'Agent is in observe-only mode.'}
          </span>
        </span>
        <button
          type="button"
          onClick={onToggle}
          className={`relative inline-flex h-6 w-11 rounded-full transition ${
            autonomous ? 'bg-success' : 'bg-border'
          }`}
          aria-pressed={autonomous}
          aria-label="Toggle autonomous mode"
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition translate-y-0.5 ${
              autonomous ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </label>

      <label className="block">
        <span className="text-xs block mb-1 font-semibold">BUY AMOUNT (BNB)</span>
        <input
          type="number"
          min="0"
          max="10"
          step="0.001"
          value={buyAmount}
          onChange={(e) => setBuyAmount(e.target.value)}
          onBlur={onBuyAmountBlur}
          className="w-full bg-bg border border-border rounded px-2 py-1 text-xs tabular-nums focus:outline-none focus:border-accent"
        />
      </label>

      <label className="block">
        <span className="text-xs block mb-1 font-semibold">GRAD THRESHOLD (0–100)</span>
        <input
          type="number"
          min="0"
          max="100"
          step="1"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
          onBlur={onThresholdBlur}
          className="w-full bg-bg border border-border rounded px-2 py-1 text-xs tabular-nums focus:outline-none focus:border-accent"
        />
      </label>
    </section>
  );
}
