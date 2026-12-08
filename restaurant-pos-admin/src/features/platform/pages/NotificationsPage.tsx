import { EmptyState } from '@/components/shared/EmptyState.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { type NotificationChannel, useNotificationsStore } from '@/stores/notifications.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck, Megaphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { notificationsApi } from '../api/notifications.api.js';

export function NotificationsPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canBroadcast = hasPermission(currentUser, PERMISSIONS.NOTIFICATIONS_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [channel, setChannel] = useState<NotificationChannel>('IN_APP');

  const query = useQuery({
    queryKey: queryKeys.notifications.inbox({ page, unreadOnly }),
    queryFn: async () => {
      const res = await notificationsApi.list({
        page,
        limit: 20,
        unreadOnly: unreadOnly || undefined,
      });
      if (page === 1 && !unreadOnly) {
        useNotificationsStore.getState().setNotifications(res.items, res.unreadCount);
      }
      return res;
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: async (_, id) => {
      useNotificationsStore.getState().markRead(id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: async () => {
      useNotificationsStore.getState().markAllRead();
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      toast.success('All notifications marked read');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.remove(id),
    onSuccess: async (_, id) => {
      useNotificationsStore.getState().removeNotification(id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      toast.success('Notification deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const broadcastMutation = useMutation({
    mutationFn: () =>
      notificationsApi.broadcastToOutlet(outletId!, {
        title: title.trim(),
        body: body.trim(),
        channel,
        type: 'ADMIN_BROADCAST',
      }),
    onSuccess: async (res) => {
      setBroadcastOpen(false);
      setTitle('');
      setBody('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      toast.success(`Broadcast sent to ${res.sentCount ?? 'all'} outlet staff`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const items = query.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 20));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        description="Real-time alerts for inventory shortages, refunds, day-end events, and outlet announcements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(query.data?.unreadCount ?? 0) > 0 ? (
              <Button
                type="button"
                variant="outline"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
              >
                <CheckCheck className="size-4" aria-hidden="true" />
                Mark All Read ({query.data?.unreadCount})
              </Button>
            ) : null}

            {canBroadcast && outletId ? (
              <Button type="button" onClick={() => setBroadcastOpen(true)}>
                <Megaphone className="size-4" aria-hidden="true" />
                Outlet Broadcast
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={!unreadOnly ? 'default' : 'outline'}
          onClick={() => {
            setUnreadOnly(false);
            setPage(1);
          }}
        >
          All Alerts
        </Button>
        <Button
          type="button"
          size="sm"
          variant={unreadOnly ? 'default' : 'outline'}
          onClick={() => {
            setUnreadOnly(true);
            setPage(1);
          }}
        >
          Unread Only
        </Button>
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" aria-hidden="true" />}
          title="Inbox is empty"
          description={unreadOnly ? 'No unread notifications remaining.' : 'You are all caught up.'}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 shadow-sm ${
                item.isRead
                  ? 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                  : 'border-[var(--brand-primary)]/40 bg-[var(--brand-primary)]/5'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-[var(--ink-primary)]">{item.title}</h3>
                  <StatusBadge status={item.isRead ? 'READ' : 'UNREAD'} />
                  <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                    {item.type}
                  </span>
                </div>
                <p className="text-sm text-[var(--ink-secondary)]">{item.body}</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  {formatInTimezone(item.createdAt)} • Channel: {item.channel}
                </p>
              </div>

              <div className="flex items-center gap-1">
                {!item.isRead ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={markReadMutation.isPending}
                    onClick={() => markReadMutation.mutate(item.id)}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    Mark Read
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-[var(--status-danger)]"
                  aria-label="Delete notification"
                  onClick={() => deleteMutation.mutate(item.id)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}

          {totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-[var(--ink-muted)]">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <SideDrawer
        open={broadcastOpen}
        onOpenChange={setBroadcastOpen}
        title="Broadcast Notification to Outlet Staff"
        isBusy={broadcastMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            broadcastMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="bc-channel" className="block text-sm font-medium">
              Delivery Channel
            </label>
            <select
              id="bc-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as NotificationChannel)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="IN_APP">In-App Live Alert</option>
              <option value="PUSH">Push Notification</option>
              <option value="EMAIL">Email</option>
              <option value="SMS">SMS</option>
            </select>
          </div>
          <div>
            <label htmlFor="bc-title" className="block text-sm font-medium">
              Title *
            </label>
            <Input
              id="bc-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Menu Update / VIP Reservation Alert"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="bc-body" className="block text-sm font-medium">
              Message *
            </label>
            <textarea
              id="bc-body"
              required
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write instructions for captains, cashiers, and kitchen..."
              className="mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setBroadcastOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={broadcastMutation.isPending}>
              Send Broadcast
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
