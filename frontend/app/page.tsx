'use client';

import { useEffect, useState } from 'react';
import { useSse } from '@/lib/useSse';
import { getCurves, getDecisions, getPositions } from '@/lib/api';
import type { CurveSnapshot } from '@/lib/api';
import type { Address, Position, DecisionLogEntry } from '@/lib/types';

import { StatusBar } from '@/components/StatusBar';
import { CurvesPanel } from '@/components/CurvesPanel';
import { DecisionsPanel } from '@/components/DecisionsPanel';
import { PositionsPanel } from '@/components/PositionsPanel';
import { ControlsPanel } from '@/components/ControlsPanel';

export default function Page() {
  const sse = useSse();

  // One-time hydration: pull snapshot state so the UI isn't empty until the next SSE event.
  const [hydratedCurves, setHydratedCurves] = useState<CurveSnapshot[]>([]);
  const [hydratedPositions, setHydratedPositions] = useState<Position[]>([]);
  const [hydratedDecisions, setHydratedDecisions] = useState<DecisionLogEntry[]>([]);

  useEffect(() => {
    getCurves().then((r) => setHydratedCurves(r.curves)).catch(() => { /* ignore */ });
    getPositions('all').then((r) => setHydratedPositions(r.positions)).catch(() => { /* ignore */ });
    getDecisions(50).then((r) => setHydratedDecisions(r.decisions)).catch(() => { /* ignore */ });
  }, []);

  // Merge hydrated snapshot with live SSE state. SSE data always wins when present.
  const curveRows: CurveSnapshot[] = sse.curves.size > 0
    ? [...sse.curves.values()]
    : hydratedCurves;

  const positionList: Position[] = sse.positions.size > 0
    ? [...sse.positions.values()]
    : hydratedPositions;

  const decisions = sse.decisions.length > 0 ? sse.decisions : hydratedDecisions;

  return (
    <main className="max-w-[1400px] mx-auto">
      <StatusBar connected={sse.connected} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
        <div className="lg:col-span-2 space-y-4">
          <CurvesPanel rows={curveRows} scores={sse.scores} verdicts={sse.verdicts} />
          <PositionsPanel positions={positionList} livePrices={sse.positionPrices} />
        </div>
        <div className="space-y-4">
          <ControlsPanel config={sse.config} />
          <DecisionsPanel decisions={decisions} />
        </div>
      </div>
    </main>
  );
}
