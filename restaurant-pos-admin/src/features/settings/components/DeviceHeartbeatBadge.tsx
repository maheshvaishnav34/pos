import { formatInTimezone } from '@/lib/date.js';
import { Wifi, WifiOff } from 'lucide-react';

export function DeviceHeartbeatBadge({
  isOnline,
  lastHeartbeatAt,
}: {
  isOnline: boolean;
  lastHeartbeatAt?: string | null;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          isOnline
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
        }`}
      >
        {isOnline ? (
          <Wifi className="size-3.5" aria-hidden="true" />
        ) : (
          <WifiOff className="size-3.5" aria-hidden="true" />
        )}
        {isOnline ? 'Online' : 'Offline'}
      </span>
      <span className="text-[11px] text-[var(--ink-muted)]">
        Last ping: {formatInTimezone(lastHeartbeatAt)}
      </span>
    </div>
  );
}
