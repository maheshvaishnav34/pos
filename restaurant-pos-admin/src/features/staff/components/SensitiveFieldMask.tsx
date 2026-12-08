import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.js';
import { Check, Copy, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

export function SensitiveFieldMask({
  value,
  canReveal,
  label,
}: {
  value?: string | null;
  canReveal: boolean;
  label: string;
}) {
  const [copied, setCopied] = useState(false);

  if (!canReveal || !value) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            aria-label={`${label}: Restricted`}
            className="inline-flex cursor-help items-center gap-1 rounded bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-xs text-[var(--ink-muted)]"
          >
            <ShieldAlert className="size-3" aria-hidden="true" />
            ••••••••
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {canReveal ? `No ${label} on file` : 'Requires staff.manage permission'}
        </TooltipContent>
      </Tooltip>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied`);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--ink-primary)]">
      <span>{value}</span>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        onClick={() => void handleCopy()}
        className="cursor-pointer rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--brand-primary)]"
      >
        {copied ? (
          <Check className="size-3.5 text-[var(--status-success)]" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
      </button>
    </span>
  );
}
