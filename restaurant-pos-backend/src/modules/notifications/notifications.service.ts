import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ListNotificationsQueryDto } from './dto/notifications.dto.js';
import type {
  NotificationView,
  PaginatedNotificationsResult,
} from './interfaces/notification.interface.js';
import { toNotificationView } from './notification-dispatch.service.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async getInbox(
    query: ListNotificationsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedNotificationsResult> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = {
      userId: actor.id,
      ...(query.unreadOnly ? { isRead: false } : {}),
      ...(query.type ? { type: query.type.trim().toUpperCase() } : {}),
    };

    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId: actor.id, isRead: false } }),
    ]);

    return {
      items: rows.map(toNotificationView),
      total,
      unreadCount,
      page,
      limit,
    };
  }

  async markRead(id: string, actor: AuthenticatedUser): Promise<NotificationView> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId: actor.id },
    });
    if (!existing) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    if (existing.isRead) {
      return toNotificationView(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    return toNotificationView(updated);
  }

  async markAllRead(actor: AuthenticatedUser): Promise<{ updatedCount: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId: actor.id, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    return { updatedCount: result.count };
  }

  async deleteNotification(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId: actor.id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    await this.prisma.notification.delete({ where: { id } });
    return { deleted: true, id };
  }
}
