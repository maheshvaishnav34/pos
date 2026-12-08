import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { AppNotification } from '@/stores/notifications.store.js';
import type {
  BroadcastNotificationPayload,
  NotificationInboxResponse,
} from '../types/platform.types.js';

export const notificationsApi = {
  list: (params: { page?: number; limit?: number; unreadOnly?: boolean; type?: string } = {}) =>
    apiGet<NotificationInboxResponse>('/notifications', { params: cleanQueryParams(params) }),

  markRead: (id: string) => apiPatch<AppNotification>(`/notifications/${id}/read`, {}),

  markAllRead: () => apiPatch<{ updatedCount?: number }>('/notifications/read-all', {}),

  remove: (id: string) => apiDelete<{ deleted?: boolean }>(`/notifications/${id}`),

  broadcastToOutlet: (outletId: string, payload: BroadcastNotificationPayload) =>
    apiPost<{ sentCount?: number }>(`/outlets/${outletId}/notifications/broadcast`, payload),
};
