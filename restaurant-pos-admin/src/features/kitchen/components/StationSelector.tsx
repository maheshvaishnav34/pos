import { cn } from '@/lib/cn.js';
import type { KitchenStation } from '../types/kitchen.types.js';

export interface StationSelectorProps {
  stations: KitchenStation[];
  selectedStationCode: string | null;
  onSelect: (stationCode: string | null) => void;
}

export function StationSelector({ stations, selectedStationCode, onSelect }: StationSelectorProps) {
  return (
    <div role="tablist" aria-label="Kitchen stations" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        role="tab"
        aria-selected={selectedStationCode === null}
        onClick={() => onSelect(null)}
        className={cn(
          'cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
          selectedStationCode === null
            ? 'bg-[var(--brand-primary)] text-white shadow-xs'
            : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white',
        )}
      >
        All Stations
      </button>

      {stations
        .filter((s) => s.isActive)
        .map((station) => {
          const active = selectedStationCode === station.code;
          return (
            <button
              key={station.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(station.code)}
              className={cn(
                'cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
                active
                  ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white',
              )}
            >
              {station.name} <span className="ml-1 opacity-75">({station.code})</span>
            </button>
          );
        })}
    </div>
  );
}
