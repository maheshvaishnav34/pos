import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { formatInTimezone } from '@/lib/date.js';
import { Star } from 'lucide-react';
import { useState } from 'react';
import type { FeedbackRating, FeedbackStatus, FeedbackTicket } from '../types/crm.types.js';

const RATING_COUNT: Record<FeedbackRating, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

export function FeedbackTicketCard({
  ticket,
  canRespond,
  isBusy,
  onRespond,
}: {
  ticket: FeedbackTicket;
  canRespond: boolean;
  isBusy: boolean;
  onRespond: (id: string, payload: { status: FeedbackStatus; responseNotes: string }) => void;
}) {
  const [status, setStatus] = useState<FeedbackStatus>(ticket.status);
  const [notes, setNotes] = useState(ticket.responseNotes ?? '');
  const stars = RATING_COUNT[ticket.rating] ?? 5;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">
              {ticket.customer?.name ?? 'Anonymous Guest'}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {ticket.source} • {formatInTimezone(ticket.createdAt)}
            </p>
          </div>
          <StatusBadge status={ticket.status} />
        </div>

        <div
          className="flex items-center gap-0.5 text-amber-400"
          aria-label={`${stars} out of 5 stars`}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              className={`size-4 ${i < stars ? 'fill-current' : 'text-slate-300'}`}
              aria-hidden="true"
            />
          ))}
        </div>

        <p className="text-sm text-[var(--ink-secondary)]">
          {ticket.comment ?? 'No written comment.'}
        </p>
      </div>

      {canRespond ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRespond(ticket.id, {
              status,
              responseNotes: notes.trim() || 'Reviewed by outlet manager',
            });
          }}
          className="space-y-2 border-t border-[var(--border-subtle)] pt-3"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Select value={status} onValueChange={(v) => setStatus(v as FeedbackStatus)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="ACKNOWLEDGED">Acknowledged</SelectItem>
                <SelectItem value="RESOLVED">Resolved</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
            <div className="sm:col-span-2">
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Manager response notes..."
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isBusy}>
              Save Response
            </Button>
          </div>
        </form>
      ) : ticket.responseNotes ? (
        <p className="rounded-lg bg-[var(--surface-muted)] p-2.5 text-xs text-[var(--ink-secondary)]">
          Response: {ticket.responseNotes}
        </p>
      ) : null}
    </article>
  );
}
