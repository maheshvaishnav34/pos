import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { type Notification, NotificationChannel, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { BroadcastNotificationDto } from './dto/notifications.dto.js';
import type { NotificationView } from './interfaces/notification.interface.js';

export function toNotificationView(row: Notification): NotificationView {
  return {
    id: row.id,
    userId: row.userId,
    businessId: row.businessId,
    outletId: row.outletId,
    type: row.type,
    title: row.title,
    body: row.body,
    metadata: row.metadata,
    isRead: row.isRead,
    readAt: row.readAt,
    deliveredAt: row.deliveredAt,
    channel: row.channel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface DispatchNotificationInput {
  userId: string;
  businessId?: string | null;
  outletId?: string | null;
  type: string;
  title: string;
  body: string;
  channel?: NotificationChannel;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationDispatchService {
  private readonly logger = new Logger(NotificationDispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  async dispatchToUser(input: DispatchNotificationInput): Promise<NotificationView> {
    const channel = input.channel ?? NotificationChannel.IN_APP;
    const deliveredAt = new Date();

    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        businessId: input.businessId ?? null,
        outletId: input.outletId ?? null,
        type: input.type.trim().toUpperCase(),
        title: input.title.trim(),
        body: input.body.trim(),
        channel,
        deliveredAt,
        ...(input.metadata !== undefined
          ? { metadata: input.metadata as Prisma.InputJsonValue }
          : {}),
      },
    });

    if (channel !== NotificationChannel.IN_APP) {
      this.logger.log(
        `Dispatched ${channel} notification ${created.id} (${created.type}) to user ${created.userId}`,
      );
    }

    this.eventEmitter?.emit('notification.created', {
      id: created.id,
      userId: created.userId,
      businessId: created.businessId,
      outletId: created.outletId,
      type: created.type,
      title: created.title,
      body: created.body,
      channel: created.channel,
      metadata: created.metadata,
      createdAt: created.createdAt,
    });

    return toNotificationView(created);
  }

  private async resolveOutletRecipientIds(outletId: string, businessId: string): Promise<string[]> {
    const prismaPart: Partial<typeof this.prisma> = this.prisma;
    if (
      typeof prismaPart.userOutletAccess?.findMany !== 'function' ||
      typeof prismaPart.businessUser?.findMany !== 'function'
    ) {
      return [];
    }

    const [outletAccesses, owners] = await Promise.all([
      prismaPart.userOutletAccess.findMany({
        where: { outletId, isActive: true },
        select: { userId: true },
      }),
      prismaPart.businessUser.findMany({
        where: { businessId, isOwner: true, isActive: true },
        select: { userId: true },
      }),
    ]);

    const uniqueIds = new Set<string>();
    for (const oa of outletAccesses) uniqueIds.add(oa.userId);
    for (const owner of owners) uniqueIds.add(owner.userId);
    return Array.from(uniqueIds);
  }

  async broadcastToOutlet(
    outletId: string,
    dto: BroadcastNotificationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true, name: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const recipientIds = await this.resolveOutletRecipientIds(outletId, outlet.businessId);
    if (recipientIds.length === 0) {
      recipientIds.push(actor.id);
    }

    const notifications: NotificationView[] = [];
    for (const userId of recipientIds) {
      const dispatched = await this.dispatchToUser({
        userId,
        businessId: outlet.businessId,
        outletId,
        type: dto.type ?? 'BROADCAST',
        title: dto.title,
        body: dto.body,
        channel: dto.channel ?? NotificationChannel.IN_APP,
        metadata: dto.metadata,
      });
      notifications.push(dispatched);
    }

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'notifications.broadcast',
      targetType: 'NOTIFICATION',
      targetId: outletId,
      status: 'SUCCESS',
      metadata: {
        recipientCount: notifications.length,
        type: dto.type ?? 'BROADCAST',
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      outletId,
      dispatchedCount: notifications.length,
      notifications,
    };
  }

  @OnEvent('day_end.closed')
  async handleDayEndClosed(payload: { outletId: string; businessDate?: string }) {
    try {
      const prismaPart: Partial<typeof this.prisma> = this.prisma;
      if (
        typeof prismaPart.notification?.create !== 'function' ||
        typeof prismaPart.outlet?.findUnique !== 'function'
      ) {
        return;
      }

      const outlet = await prismaPart.outlet.findUnique({
        where: { id: payload.outletId },
        select: { id: true, businessId: true, name: true },
      });
      if (!outlet) return;

      const recipients = await this.resolveOutletRecipientIds(outlet.id, outlet.businessId);
      for (const userId of recipients) {
        await this.dispatchToUser({
          userId,
          businessId: outlet.businessId,
          outletId: outlet.id,
          type: 'DAY_END',
          title: `Day-End Closed (${outlet.name})`,
          body: `Business date ${payload.businessDate ?? 'today'} has been closed.`,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed dispatching day_end.closed notification: ${String(err)}`);
    }
  }

  @OnEvent('stock.low_stock')
  async handleLowStockAlert(payload: {
    outletId: string;
    ingredientName?: string;
    alertType?: string;
  }) {
    try {
      const prismaPart: Partial<typeof this.prisma> = this.prisma;
      if (
        typeof prismaPart.notification?.create !== 'function' ||
        typeof prismaPart.outlet?.findUnique !== 'function'
      ) {
        return;
      }

      const outlet = await prismaPart.outlet.findUnique({
        where: { id: payload.outletId },
        select: { id: true, businessId: true, name: true },
      });
      if (!outlet) return;

      const recipients = await this.resolveOutletRecipientIds(outlet.id, outlet.businessId);
      for (const userId of recipients) {
        await this.dispatchToUser({
          userId,
          businessId: outlet.businessId,
          outletId: outlet.id,
          type: 'LOW_STOCK',
          title: `Stock Alert (${outlet.name})`,
          body: `${payload.ingredientName ?? 'Ingredient'} reached ${payload.alertType ?? 'LOW_STOCK'}.`,
        });
      }
    } catch (err) {
      this.logger.warn(`Failed dispatching stock.low_stock notification: ${String(err)}`);
    }
  }
}
