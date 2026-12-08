import { Button } from '@/components/ui/button.js';
import { formatInTimezone } from '@/lib/date.js';
import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useNotificationsStore } from '@/stores/notifications.store.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCheck, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { notificationsApi } from '../api/notifications.api.js';

export function NotificationDropdown({ onClose }: { onClose: () => void }) {
  const notifications = useNotificationsStore((s) => s.notifications);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const markReadStore = useNotificationsStore((s) => s.markRead);
  const markAllReadStore = useNotificationsStore((s) => s.markAllRead);
  const queryClient = useQueryClient();

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: async (_, id) => {
      markReadStore(id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: async () => {
      markAllReadStore();
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      toast.success('All notifications marked as read');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const previewItems = notifications.slice(0, 6);

  return (
    <div
      role="region"
      aria-label="Recent notifications"
      className="absolute right-0 top-12 z-50 w-88 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 shadow-xl sm:w-96"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
        <div>
          <p className="text-sm font-bold text-[var(--ink-primary)]">Notifications</p>
          <p className="text-[11px] text-[var(--ink-muted)]">{unreadCount} unread alert(s)</p>
        </div>

        {unreadCount > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="size-3.5" aria-hidden="true" />
            Mark all read
          </Button>
        ) : null}
      </div>

      <div className="my-2 max-h-80 space-y-1.5 overflow-y-auto pr-1">
        {previewItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
            No notifications yet. Live alerts for KOT delays, low stock & day-end appear here.
          </p>
        ) : (
          previewItems.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-2.5 text-xs transition ${
                item.isRead
                  ? 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                  : 'border-[var(--brand-primary)]/30 bg-[var(--brand-primary)]/5'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--ink-primary)]">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[var(--ink-secondary)]">{item.body}</p>
                  <p className="mt-1 text-[10px] text-[var(--ink-muted)]">
                    {formatInTimezone(item.createdAt)} • {item.type}
                  </p>
                </div>
                {!item.isRead ? (
                  <button
                    type="button"
                    onClick={() => markReadMutation.mutate(item.id)}
                    aria-label="Mark notification read"
                    className="shrink-0 rounded-lg p-1 text-[var(--brand-primary)] hover:bg-[var(--brand-primary)]/10"
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-2">
        <Link
          to="/notifications"
          onClick={onClose}
          className="flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <span>Open Full Notification Center</span>
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
