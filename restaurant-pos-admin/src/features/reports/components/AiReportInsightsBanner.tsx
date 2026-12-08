import { Button } from '@/components/ui/button.js';
import { Sparkles } from 'lucide-react';

export function AiReportInsightsBanner({
  summaryText,
  onOpenCopilot,
}: {
  summaryText: string;
  onOpenCopilot: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/25">
      <div className="flex items-start gap-2">
        <Sparkles
          className="mt-0.5 size-4 shrink-0 text-[var(--brand-primary)]"
          aria-hidden="true"
        />
        <div>
          <p className="font-bold text-[var(--ink-primary)]">AI Report Insight</p>
          <p className="text-[var(--ink-secondary)]">{summaryText}</p>
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onOpenCopilot}>
        Ask AI Copilot
      </Button>
    </div>
  );
}
