import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { feedbackApi } from '../api/feedback.api.js';
import { FeedbackTicketCard } from '../components/FeedbackTicketCard.js';
import type { FeedbackRating, FeedbackStatus } from '../types/crm.types.js';

const ALL = '__ALL__';

export function FeedbackPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canRespond = hasPermission(user, PERMISSIONS.FEEDBACK_RESPOND);
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState(ALL);
  const [ratingFilter, setRatingFilter] = useState(ALL);

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.crm.feedback(outletId, { status: statusFilter, rating: ratingFilter })
      : ['crm', 'feedback', 'none'],
    queryFn: () =>
      feedbackApi.list(outletId!, {
        status: statusFilter === ALL ? undefined : (statusFilter as FeedbackStatus),
        rating: ratingFilter === ALL ? undefined : (ratingFilter as FeedbackRating),
        limit: 40,
      }),
    enabled: Boolean(outletId),
  });

  const respondMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { status: FeedbackStatus; responseNotes: string };
    }) => feedbackApi.respond(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Feedback response saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Customer Feedback" description="Guest ratings and complaint triage." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Customer Feedback" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Feedback & Reviews"
        description="Track guest star ratings and resolve service recovery tickets."
        actions={
          <div className="flex flex-wrap gap-2">
            <div className="w-40">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Statuses</SelectItem>
                  <SelectItem value="OPEN">Open</SelectItem>
                  <SelectItem value="ACKNOWLEDGED">Acknowledged</SelectItem>
                  <SelectItem value="RESOLVED">Resolved</SelectItem>
                  <SelectItem value="CLOSED">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-36">
              <Select value={ratingFilter} onValueChange={setRatingFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Ratings" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Ratings</SelectItem>
                  <SelectItem value="FIVE">5 Stars</SelectItem>
                  <SelectItem value="FOUR">4 Stars</SelectItem>
                  <SelectItem value="THREE">3 Stars</SelectItem>
                  <SelectItem value="TWO">2 Stars</SelectItem>
                  <SelectItem value="ONE">1 Star</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(query.data?.items ?? []).map((ticket) => (
          <FeedbackTicketCard
            key={ticket.id}
            ticket={ticket}
            canRespond={canRespond}
            isBusy={respondMutation.isPending}
            onRespond={(id, payload) => respondMutation.mutate({ id, payload })}
          />
        ))}
      </div>

      {(query.data?.items.length ?? 0) === 0 && !query.isLoading ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-10 text-center text-sm text-[var(--ink-muted)]">
          No customer feedback tickets match the selected filters.
        </div>
      ) : null}
    </div>
  );
}
