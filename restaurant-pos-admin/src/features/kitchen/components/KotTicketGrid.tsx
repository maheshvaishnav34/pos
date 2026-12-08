import type { KOT, KotItem, KotStatus } from '@/stores/kitchen.store.js';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Utensils } from 'lucide-react';
import { useRef } from 'react';
import { KotTicket } from './KotTicket.js';

export interface KotTicketGridProps {
  kots: KOT[];
  canManageKot: boolean;
  isBusy?: boolean;
  onAdvance: (kotId: string, currentStatus: KotStatus) => void;
  onReject: (kot: KOT) => void;
  onRefire: (kotId: string) => void;
  onInspectItem?: (item: KotItem) => void;
}

const COLUMNS_PER_ROW = 3;

export function KotTicketGrid({
  kots,
  canManageKot,
  isBusy = false,
  onAdvance,
  onReject,
  onRefire,
  onInspectItem,
}: KotTicketGridProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const useVirtual = kots.length > 20;
  const rowCount = Math.ceil(kots.length / COLUMNS_PER_ROW);

  const virtualizer = useVirtualizer({
    count: useVirtual ? rowCount : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 340,
    overscan: 2,
  });

  if (kots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 py-16 text-center text-slate-300">
        <Utensils className="mb-3 size-10 text-slate-500" aria-hidden="true" />
        <p className="text-lg font-semibold text-white">No Active KOTs</p>
        <p className="mt-1 text-sm text-slate-400">
          Incoming orders sent to the kitchen will stream here automatically.
        </p>
      </div>
    );
  }

  if (!useVirtual) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {kots.map((kot) => (
          <KotTicket
            key={kot.id}
            kot={kot}
            canManageKot={canManageKot}
            isBusy={isBusy}
            onAdvance={onAdvance}
            onReject={onReject}
            onRefire={onRefire}
            onInspectItem={onInspectItem}
          />
        ))}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="h-[calc(100vh-14rem)] overflow-y-auto pr-1">
      <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const startIdx = virtualRow.index * COLUMNS_PER_ROW;
          const rowItems = kots.slice(startIdx, startIdx + COLUMNS_PER_ROW);
          return (
            <div
              key={virtualRow.key}
              className="absolute top-0 left-0 grid w-full grid-cols-1 gap-4 pb-4 md:grid-cols-2 xl:grid-cols-3"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              {rowItems.map((kot) => (
                <KotTicket
                  key={kot.id}
                  kot={kot}
                  canManageKot={canManageKot}
                  isBusy={isBusy}
                  onAdvance={onAdvance}
                  onReject={onReject}
                  onRefire={onRefire}
                  onInspectItem={onInspectItem}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
