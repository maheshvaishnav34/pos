import { Button } from '@/components/ui/button.js';
import { formatCurrency } from '@/lib/decimal.js';
import type { PosOrderRecord } from '@/features/orders/api/orders.api.js';
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Clock, GripHorizontal, Receipt, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { TableRecord, TableStatus } from '../api/tables.api.js';

interface TableCoordinates {
  x: number;
  y: number;
}

const STATUS_STYLE: Record<TableStatus, string> = {
  AVAILABLE:
    'border-emerald-400 bg-emerald-50/90 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100',
  OCCUPIED:
    'border-[var(--brand-primary)] bg-rose-50/95 text-rose-950 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-100',
  RESERVED:
    'border-amber-400 bg-amber-50/95 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100',
  CLEANING:
    'border-sky-400 bg-sky-50/95 text-sky-950 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-100',
};

function formatElapsedMmSs(startIso?: string): string {
  if (!startIso) return '00:00';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(startIso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function defaultCoordsForIndex(index: number): TableCoordinates {
  const col = index % 4;
  const row = Math.floor(index / 4);
  return { x: 20 + col * 190, y: 20 + row * 155 };
}

function DraggableTableNode({
  table,
  coords,
  activeOrder,
  canManage,
  onSelectTable,
}: {
  table: TableRecord;
  coords: TableCoordinates;
  activeOrder?: PosOrderRecord;
  canManage: boolean;
  onSelectTable: (table: TableRecord, order?: PosOrderRecord) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: table.id,
    disabled: !canManage,
  });

  const translate = transform ? CSS.Translate.toString(transform) : undefined;
  const isRound = table.capacity >= 6;

  return (
    <div
      ref={setNodeRef}
      style={{
        left: `${coords.x}px`,
        top: `${coords.y}px`,
        transform: translate,
      }}
      className={`absolute flex w-40 flex-col justify-between border-2 p-3 shadow-sm transition-shadow ${
        isRound ? 'rounded-3xl' : 'rounded-2xl'
      } ${STATUS_STYLE[table.status]} ${isDragging ? 'z-30 shadow-xl ring-2 ring-[var(--brand-primary)]' : 'z-10'}`}
    >
      <div className="flex items-start justify-between gap-1">
        <div>
          <p className="text-sm font-bold">{table.tableNumber}</p>
          <p className="text-[10px] opacity-75">{table.section?.name ?? 'Main'}</p>
        </div>
        {canManage ? (
          <button
            type="button"
            aria-label={`Drag position for ${table.tableNumber}`}
            className="cursor-grab rounded p-0.5 opacity-60 hover:opacity-100 active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripHorizontal className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1">
          <Users className="size-3" aria-hidden="true" />
          {table.capacity}
        </span>
        {table.status === 'OCCUPIED' ? (
          <span className="inline-flex items-center gap-1 font-mono font-bold">
            <Clock className="size-3" aria-hidden="true" />
            {formatElapsedMmSs(activeOrder?.createdAt)}
          </span>
        ) : (
          <span className="font-semibold">{table.status}</span>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-black/10 pt-2 dark:border-white/10">
        {activeOrder ? (
          <span className="font-mono text-[11px] font-bold">
            {formatCurrency(activeOrder.totalAmount)}
          </span>
        ) : (
          <span className="text-[10px] opacity-75">Ready</span>
        )}
        <button
          type="button"
          onClick={() => onSelectTable(table, activeOrder)}
          className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-slate-900 shadow-2xs hover:bg-white"
        >
          <Receipt className="size-3" aria-hidden="true" />
          {table.status === 'OCCUPIED' ? 'Open' : 'Seat'}
        </button>
      </div>
    </div>
  );
}

export function FloorCanvasView({
  outletId,
  tables,
  activeOrders,
  canManage,
}: {
  outletId: string;
  tables: TableRecord[];
  activeOrders: PosOrderRecord[];
  canManage: boolean;
}) {
  const navigate = useNavigate();
  const storageKey = `pos-floor-canvas:${outletId}`;
  const [, setTick] = useState(0);

  const [positions, setPositions] = useState<Record<string, TableCoordinates>>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      return saved ? (JSON.parse(saved) as Record<string, TableCoordinates>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = (event: DragEndEvent) => {
    const tableId = String(event.active.id);
    const index = Math.max(
      0,
      tables.findIndex((t) => t.id === tableId),
    );
    const current = positions[tableId] ?? defaultCoordsForIndex(index);
    const nextCoords: TableCoordinates = {
      x: Math.max(8, Math.min(760, Math.round(current.x + event.delta.x))),
      y: Math.max(8, Math.min(480, Math.round(current.y + event.delta.y))),
    };
    const next = { ...positions, [tableId]: nextCoords };
    setPositions(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const resetLayout = () => {
    setPositions({});
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const orderByTableId = new Map<string, PosOrderRecord>();
  for (const ord of activeOrders) {
    if (
      ord.tableId &&
      ['DRAFT', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'].includes(ord.status)
    ) {
      orderByTableId.set(ord.tableId, ord);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-500" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--brand-primary)]" /> Occupied (MM:SS)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-500" /> Reserved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sky-500" /> Cleaning
          </span>
        </div>
        {canManage ? (
          <Button type="button" variant="outline" size="sm" onClick={resetLayout}>
            Reset Canvas Grid
          </Button>
        ) : null}
      </div>

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="relative min-h-[540px] w-full overflow-auto rounded-2xl border border-dashed border-[var(--border-strong)] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] dark:bg-[radial-gradient(#334155_1px,transparent_1px)]">
          <div className="relative h-[580px] min-w-[920px]">
            {tables.map((table, idx) => (
              <DraggableTableNode
                key={table.id}
                table={table}
                coords={positions[table.id] ?? defaultCoordsForIndex(idx)}
                activeOrder={orderByTableId.get(table.id)}
                canManage={canManage}
                onSelectTable={(t, order) => {
                  if (order) {
                    navigate('/cashier');
                  } else {
                    navigate(`/captain?tableId=${encodeURIComponent(t.id)}`);
                  }
                }}
              />
            ))}
          </div>
        </div>
      </DndContext>
    </div>
  );
}
