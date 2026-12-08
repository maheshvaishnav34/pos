import type { KOT } from '@/stores/kitchen.store.js';
import { AlertTriangle, Clock, Flame } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { KitchenStation } from '../types/kitchen.types.js';

export function KitchenLoadBar({ kots, stations }: { kots: KOT[]; stations: KitchenStation[] }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const now = Date.now();
  const active = kots.filter((k) => k.status !== 'BUMPED' && k.status !== 'REJECTED');

  const elapsedMinutes = active.map((k) =>
    Math.max(0, Math.floor((now - new Date(k.createdAt).getTime()) / 60_000)),
  );
  const avgMins =
    elapsedMinutes.length > 0
      ? Math.round(elapsedMinutes.reduce((a, b) => a + b, 0) / elapsedMinutes.length)
      : 0;
  const overdueCount = elapsedMinutes.filter((m) => m >= 15).length;

  const countsByStation = new Map<string, number>();
  for (const kot of active) {
    const code = kot.stationCode ?? 'GENERAL';
    countsByStation.set(code, (countsByStation.get(code) ?? 0) + 1);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
          <Flame className="size-4" aria-hidden="true" />
          Kitchen Load:
        </span>
        {stations.map((st) => {
          const count = countsByStation.get(st.code) ?? 0;
          return (
            <span
              key={st.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1"
            >
              <span>{st.name}</span>
              <span className="rounded bg-slate-700 px-1.5 py-0.2 font-mono font-bold text-white tabular-nums">
                {count}
              </span>
            </span>
          );
        })}
        {stations.length === 0 ? (
          <span className="text-slate-400">Active Tickets: {active.length}</span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium">
          <Clock className="size-3.5 text-sky-400" aria-hidden="true" />
          Avg Prep: <strong className="font-mono tabular-nums">{avgMins}m</strong>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
            overdueCount > 0
              ? 'border-red-500/60 bg-red-950/60 text-red-200'
              : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
          }`}
        >
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          Overdue (&gt;15m): <strong className="font-mono tabular-nums">{overdueCount}</strong>
        </span>
      </div>
    </div>
  );
}
