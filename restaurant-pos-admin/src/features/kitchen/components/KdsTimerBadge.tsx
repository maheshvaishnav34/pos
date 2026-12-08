import { cn } from '@/lib/cn.js';
import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';

function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function KdsTimerBadge({ createdAt }: { createdAt: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const createdMs = Date.parse(createdAt);
  const elapsedSeconds = Number.isNaN(createdMs)
    ? 0
    : Math.max(0, Math.floor((nowMs - createdMs) / 1000));

  const toneClass =
    elapsedSeconds > 600
      ? 'bg-red-500/20 text-red-300 border-red-500/50 animate-pulse'
      : elapsedSeconds >= 300
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

  return (
    <span
      aria-label={`Elapsed ${formatElapsed(elapsedSeconds)}`}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums',
        toneClass,
      )}
    >
      <Clock className="size-3" aria-hidden="true" />
      {formatElapsed(elapsedSeconds)}
    </span>
  );
}
