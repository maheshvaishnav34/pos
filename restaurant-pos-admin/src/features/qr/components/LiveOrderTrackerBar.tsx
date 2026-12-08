import { apiGet } from '@/lib/api-client.js';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChefHat, Clock, Utensils } from 'lucide-react';

const TRACK_STAGES = [
  { key: 'CONFIRMED', label: 'Confirmed', icon: Clock },
  { key: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { key: 'READY', label: 'Ready', icon: CheckCircle2 },
  { key: 'SERVED', label: 'Served', icon: Utensils },
] as const;

interface PublicOrderStatusResponse {
  orderNumber: string;
  status: string;
  table?: { tableNumber: string } | null;
}

function resolveStageIndex(status: string): number {
  if (status === 'DRAFT' || status === 'CONFIRMED') return 0;
  if (status === 'PREPARING') return 1;
  if (status === 'READY') return 2;
  if (status === 'SERVED' || status === 'COMPLETED') return 3;
  return 0;
}

export function LiveOrderTrackerBar({ orderNumber }: { orderNumber: string }) {
  const statusQuery = useQuery({
    queryKey: ['public-qr-status', orderNumber],
    queryFn: () =>
      apiGet<PublicOrderStatusResponse>(
        `/public/qr/orders/${encodeURIComponent(orderNumber)}/status`,
      ),
    enabled: Boolean(orderNumber),
    refetchInterval: 8000,
  });

  const currentStatus = statusQuery.data?.status ?? 'CONFIRMED';
  const activeIdx = resolveStageIndex(currentStatus);

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-emerald-950 shadow-xs dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">Order #{orderNumber} Live Status</p>
        <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
          {currentStatus}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {TRACK_STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const reached = idx <= activeIdx;
          return (
            <div key={stage.key} className="flex flex-col items-center text-center">
              <div
                className={`flex size-8 items-center justify-center rounded-full border ${
                  reached
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-emerald-300 bg-white text-emerald-700 dark:border-emerald-800 dark:bg-slate-900'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </div>
              <span className="mt-1 text-[10px] font-semibold">{stage.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
