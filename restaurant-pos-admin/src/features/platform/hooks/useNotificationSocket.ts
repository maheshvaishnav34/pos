import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { createAdminSocket } from '@/lib/socket.js';
import { useAuthStore } from '@/stores/auth.store.js';
import {
  type AppNotification,
  type NotificationChannel,
  useNotificationsStore,
} from '@/stores/notifications.store.js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { notificationsApi } from '../api/notifications.api.js';

interface NotificationNewPayload {
  id: string;
  userId: string;
  businessId: string | null;
  outletId: string | null;
  type: string;
  title: string;
  body: string;
  channel: NotificationChannel;
  metadata?: unknown;
  createdAt: string;
}

export function useNotificationSocket() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const canView = hasPermission(user, PERMISSIONS.NOTIFICATIONS_VIEW);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!accessToken || !user || !canView) {
      return;
    }

    let cancelled = false;

    void notificationsApi
      .list({ page: 1, limit: 20 })
      .then((res) => {
        if (!cancelled) {
          useNotificationsStore.getState().setNotifications(res.items, res.unreadCount);
        }
      })
      .catch(() => {
        // Keep silent if notifications endpoint is temporarily unreachable
      });

    const socket = createAdminSocket();

    socket.on('connect', () => {
      socket.emit('notifications:join', { userId: user.id });
    });

    socket.on('notification:new', (payload: NotificationNewPayload) => {
      const record: AppNotification = {
        id: payload.id,
        userId: payload.userId,
        businessId: payload.businessId,
        outletId: payload.outletId,
        type: payload.type,
        title: payload.title,
        body: payload.body,
        metadata: payload.metadata ?? null,
        isRead: false,
        readAt: null,
        deliveredAt: payload.createdAt,
        channel: payload.channel ?? 'IN_APP',
        createdAt: payload.createdAt,
      };
      useNotificationsStore.getState().addNotification(record);
      toast.info(payload.title, { description: payload.body });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    });

    socket.connect();

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [accessToken, user, canView, queryClient]);
}
