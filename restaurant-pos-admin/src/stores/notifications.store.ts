/**
 * Zustand store — real-time notification center matching backend `NotificationView`.
 */
import { create } from 'zustand';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';

export interface AppNotification {
  id: string;
  userId: string;
  businessId: string | null;
  outletId: string | null;
  type: string;
  title: string;
  body: string;
  metadata: unknown;
  isRead: boolean;
  readAt: string | null;
  deliveredAt: string | null;
  channel: NotificationChannel;
  createdAt: string;
  updatedAt?: string;
}

interface NotificationsState {
  notifications: AppNotification[];
  unreadCount: number;
  addNotification: (n: AppNotification) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  removeNotification: (id: string) => void;
  setNotifications: (notifications: AppNotification[], unreadCount?: number) => void;
  clearAll: () => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  notifications: [],
  unreadCount: 0,
  addNotification: (n) =>
    set((state) => {
      const exists = state.notifications.some((item) => item.id === n.id);
      if (exists) return state;
      return {
        notifications: [n, ...state.notifications.slice(0, 99)],
        unreadCount: state.unreadCount + (n.isRead ? 0 : 1),
      };
    }),
  markRead: (id) =>
    set((state) => {
      const updated = state.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      return { notifications: updated, unreadCount: updated.filter((n) => !n.isRead).length };
    }),
  markAllRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    })),
  removeNotification: (id) =>
    set((state) => {
      const updated = state.notifications.filter((n) => n.id !== id);
      return { notifications: updated, unreadCount: updated.filter((n) => !n.isRead).length };
    }),
  setNotifications: (notifications, unreadCount) =>
    set({
      notifications,
      unreadCount:
        typeof unreadCount === 'number'
          ? unreadCount
          : notifications.filter((n) => !n.isRead).length,
    }),
  clearAll: () => set({ notifications: [], unreadCount: 0 }),
}));
