import type { NotificationChannel, Prisma } from '../../../generated/prisma/client.js';

export interface NotificationView {
  id: string;
  userId: string;
  businessId: string | null;
  outletId: string | null;
  type: string;
  title: string;
  body: string;
  metadata: Prisma.JsonValue | null;
  isRead: boolean;
  readAt: Date | null;
  deliveredAt: Date | null;
  channel: NotificationChannel;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedNotificationsResult {
  items: NotificationView[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}
