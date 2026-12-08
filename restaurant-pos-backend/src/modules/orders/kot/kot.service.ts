import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  KotStatus,
  OrderItemStatus,
  OrderStatus,
  Prisma,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { kotDetailInclude, toKotResponse, type KotResponseDto } from '../dto/order-response.dto.js';
import type { SendKotDto } from '../dto/send-kot.dto.js';
import type { ListKotsQueryDto, RefireKotDto, RejectKotDto } from '../dto/update-kot-status.dto.js';
import {
  ORDER_EVENT_PUBLISHER_PORT,
  type OrderEventPublisherPort,
} from '../interfaces/order-events.interface.js';
import type { PaginatedKotsResult } from '../interfaces/order.interface.js';

type DbExecutor = PrismaService | Prisma.TransactionClient;

const NON_KOT_SENDABLE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.SERVED,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
  OrderStatus.VOIDED,
];

@Injectable()
export class KotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
    @Inject(ORDER_EVENT_PUBLISHER_PORT)
    private readonly eventPublisher: OrderEventPublisherPort,
  ) {}

  private async getKotOrThrow(db: DbExecutor, kotId: string) {
    const kot = await db.kot.findUnique({
      where: { id: kotId },
      include: {
        ...kotDetailInclude,
        order: {
          select: {
            id: true,
            businessId: true,
            outletId: true,
            orderNumber: true,
            orderType: true,
            status: true,
            tableId: true,
            table: { select: { tableNumber: true } },
          },
        },
      },
    });
    if (!kot) {
      throw new NotFoundException('KOT not found');
    }
    return kot;
  }

  private async generateNextKotNumber(db: DbExecutor, outletId: string): Promise<string> {
    const seq = await db.outletOrderSequence.upsert({
      where: { outletId },
      create: { outletId, lastOrderSeq: 0, lastKotSeq: 1 },
      update: { lastKotSeq: { increment: 1 } },
      select: { lastKotSeq: true },
    });
    return `KOT-${String(seq.lastKotSeq).padStart(4, '0')}`;
  }

  async sendKot(
    orderId: string,
    dto: SendKotDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    if (NON_KOT_SENDABLE_ORDER_STATUSES.includes(order.status)) {
      throw new ConflictException(`Cannot send KOT for order in status '${order.status}'`);
    }

    const pendingItems = order.items.filter(
      (item) => item.status === OrderItemStatus.PENDING && item.kotId === null,
    );

    let targetItemIds: string[];
    if (dto.itemIds && dto.itemIds.length > 0) {
      const requestedUnique = Array.from(new Set(dto.itemIds));
      const pendingIdSet = new Set(pendingItems.map((i) => i.id));
      for (const reqId of requestedUnique) {
        if (!pendingIdSet.has(reqId)) {
          throw new BadRequestException(
            `Order item '${reqId}' is not eligible or has already been sent to kitchen`,
          );
        }
      }
      targetItemIds = requestedUnique;
    } else {
      targetItemIds = pendingItems.map((i) => i.id);
    }

    if (targetItemIds.length === 0) {
      throw new BadRequestException('No pending items available to send to kitchen');
    }

    const now = new Date();
    const promotedFromDraft = order.status === OrderStatus.DRAFT;
    const createdKot = await this.prisma.$transaction(async (tx) => {
      const kotNumber = await this.generateNextKotNumber(tx, order.outletId);

      const kot = await tx.kot.create({
        data: {
          orderId,
          outletId: order.outletId,
          kotNumber,
          status: KotStatus.SENT,
          stationCode: dto.stationCode ?? null,
          sentAt: now,
          createdById: actor.id,
        },
      });

      await tx.orderItem.updateMany({
        where: { id: { in: targetItemIds } },
        data: {
          kotId: kot.id,
          status: OrderItemStatus.SENT_TO_KITCHEN,
        },
      });

      if (order.status === OrderStatus.DRAFT) {
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.CONFIRMED,
            confirmedAt: order.confirmedAt ?? now,
          },
        });
      }

      return tx.kot.findUniqueOrThrow({
        where: { id: kot.id },
        include: kotDetailInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: order.businessId,
      outletId: order.outletId,
      action: 'kot.sent',
      targetType: 'KOT',
      targetId: createdKot.id,
      status: 'SUCCESS',
      metadata: {
        orderId,
        kotNumber: createdKot.kotNumber,
        stationCode: createdKot.stationCode,
        itemCount: targetItemIds.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.created', {
      kotId: createdKot.id,
      kotNumber: createdKot.kotNumber,
      outletId: createdKot.outletId,
      stationCode: createdKot.stationCode,
      orderId,
      orderNumber: createdKot.order.orderNumber,
      orderType: createdKot.order.orderType,
      tableNumber: createdKot.order.table?.tableNumber ?? null,
      items: createdKot.items.map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        categoryId: item.categoryId,
        name: item.name,
        variantName: item.variantName,
        quantity: item.quantity,
      })),
      createdAt: createdKot.createdAt,
    });

    if (promotedFromDraft) {
      await this.eventPublisher.publish('order.confirmed', {
        orderId: createdKot.orderId,
        orderNumber: createdKot.order.orderNumber,
        outletId: createdKot.outletId,
        status: OrderStatus.CONFIRMED,
        updatedAt: now,
      });
    }

    return toKotResponse(createdKot);
  }

  async listOutletKots(
    outletId: string,
    query: ListKotsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedKotsResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.KotWhereInput = { outletId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.stationCode) {
      where.stationCode = query.stationCode;
    }
    if (query.orderId) {
      where.orderId = query.orderId;
    }
    if (query.date) {
      where.createdAt = {
        gte: new Date(`${query.date}T00:00:00.000Z`),
        lte: new Date(`${query.date}T23:59:59.999Z`),
      };
    } else if (query.startDate || query.endDate) {
      where.createdAt = {
        ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
        ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
      };
    }

    const [kots, total] = await Promise.all([
      this.prisma.kot.findMany({
        where,
        include: kotDetailInclude,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.kot.count({ where }),
    ]);

    return {
      items: kots.map(toKotResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getKotById(kotId: string, actor: AuthenticatedUser): Promise<KotResponseDto> {
    const kot = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, kot.outletId);
    return toKotResponse(kot);
  }

  async acceptKot(
    kotId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== KotStatus.PENDING && existing.status !== KotStatus.SENT) {
      throw new ConflictException(
        `Only PENDING or SENT KOTs can be accepted (current status: ${existing.status})`,
      );
    }

    const updated = await this.prisma.kot.update({
      where: { id: kotId },
      data: {
        status: KotStatus.ACCEPTED,
        acceptedAt: new Date(),
      },
      include: kotDetailInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.accepted',
      targetType: 'KOT',
      targetId: kotId,
      status: 'SUCCESS',
      metadata: { kotNumber: updated.kotNumber, orderId: updated.orderId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.accepted', {
      kotId: updated.id,
      kotNumber: updated.kotNumber,
      status: updated.status,
      outletId: updated.outletId,
      stationCode: updated.stationCode,
      updatedAt: updated.updatedAt,
    });

    return toKotResponse(updated);
  }

  async prepareKot(
    kotId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== KotStatus.SENT && existing.status !== KotStatus.ACCEPTED) {
      throw new ConflictException(
        `Only SENT or ACCEPTED KOTs can move to PREPARING (current status: ${existing.status})`,
      );
    }

    const now = new Date();
    const promotedOrderToPreparing =
      existing.order.status === OrderStatus.DRAFT ||
      existing.order.status === OrderStatus.CONFIRMED;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: { kotId, status: { not: OrderItemStatus.CANCELLED } },
        data: { status: OrderItemStatus.PREPARING },
      });

      if (
        existing.order.status === OrderStatus.DRAFT ||
        existing.order.status === OrderStatus.CONFIRMED
      ) {
        await tx.order.update({
          where: { id: existing.orderId },
          data: { status: OrderStatus.PREPARING },
        });
      }

      return tx.kot.update({
        where: { id: kotId },
        data: {
          status: KotStatus.PREPARING,
          preparedAt: now,
        },
        include: kotDetailInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.preparing',
      targetType: 'KOT',
      targetId: kotId,
      status: 'SUCCESS',
      metadata: { kotNumber: updated.kotNumber, orderId: updated.orderId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.preparing', {
      kotId: updated.id,
      kotNumber: updated.kotNumber,
      status: updated.status,
      outletId: updated.outletId,
      stationCode: updated.stationCode,
      updatedAt: updated.updatedAt,
    });

    if (promotedOrderToPreparing) {
      await this.eventPublisher.publish('order.preparing', {
        orderId: updated.orderId,
        orderNumber: updated.order.orderNumber,
        outletId: updated.outletId,
        status: OrderStatus.PREPARING,
        updatedAt: now,
      });
    }

    return toKotResponse(updated);
  }

  async markKotReady(
    kotId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (
      existing.status !== KotStatus.SENT &&
      existing.status !== KotStatus.ACCEPTED &&
      existing.status !== KotStatus.PREPARING
    ) {
      throw new ConflictException(
        `KOT cannot transition to READY from status '${existing.status}'`,
      );
    }

    const now = new Date();
    let orderPromotedToReady = false;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: { kotId, status: { not: OrderItemStatus.CANCELLED } },
        data: { status: OrderItemStatus.READY },
      });

      const kotReady = await tx.kot.update({
        where: { id: kotId },
        data: {
          status: KotStatus.READY,
          readyAt: now,
        },
        include: kotDetailInclude,
      });

      const orderKots = await tx.kot.findMany({
        where: {
          orderId: existing.orderId,
          status: { not: KotStatus.REJECTED },
        },
        select: { id: true, status: true },
      });

      const allKotsReady =
        orderKots.length > 0 &&
        orderKots.every((k) => k.status === KotStatus.READY || k.status === KotStatus.BUMPED);

      if (
        allKotsReady &&
        (existing.order.status === OrderStatus.CONFIRMED ||
          existing.order.status === OrderStatus.PREPARING ||
          existing.order.status === OrderStatus.DRAFT)
      ) {
        await tx.order.update({
          where: { id: existing.orderId },
          data: {
            status: OrderStatus.READY,
            preparedAt: now,
          },
        });
        orderPromotedToReady = true;
      }

      return kotReady;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.ready',
      targetType: 'KOT',
      targetId: kotId,
      status: 'SUCCESS',
      metadata: {
        kotNumber: updated.kotNumber,
        orderId: updated.orderId,
        orderPromotedToReady,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.ready', {
      kotId: updated.id,
      kotNumber: updated.kotNumber,
      status: updated.status,
      outletId: updated.outletId,
      stationCode: updated.stationCode,
      updatedAt: updated.updatedAt,
    });

    if (orderPromotedToReady) {
      await this.eventPublisher.publish('order.ready', {
        orderId: updated.orderId,
        orderNumber: updated.order.orderNumber,
        outletId: updated.outletId,
        status: OrderStatus.READY,
        updatedAt: now,
      });
    }

    return toKotResponse(updated);
  }

  async bumpKot(
    kotId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== KotStatus.READY) {
      throw new ConflictException(
        `Only READY KOTs can be bumped (current status: ${existing.status})`,
      );
    }

    const updated = await this.prisma.kot.update({
      where: { id: kotId },
      data: {
        status: KotStatus.BUMPED,
        bumpedAt: new Date(),
      },
      include: kotDetailInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.bumped',
      targetType: 'KOT',
      targetId: kotId,
      status: 'SUCCESS',
      metadata: { kotNumber: updated.kotNumber, orderId: updated.orderId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.bumped', {
      kotId: updated.id,
      kotNumber: updated.kotNumber,
      status: updated.status,
      outletId: updated.outletId,
      stationCode: updated.stationCode,
      updatedAt: updated.updatedAt,
    });

    return toKotResponse(updated);
  }

  async rejectKot(
    kotId: string,
    dto: RejectKotDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (
      existing.status !== KotStatus.PENDING &&
      existing.status !== KotStatus.SENT &&
      existing.status !== KotStatus.ACCEPTED &&
      existing.status !== KotStatus.PREPARING
    ) {
      throw new ConflictException(`Cannot reject KOT in status '${existing.status}'`);
    }

    const updated = await this.prisma.kot.update({
      where: { id: kotId },
      data: {
        status: KotStatus.REJECTED,
        rejectedAt: new Date(),
        rejectReason: dto.reason,
      },
      include: kotDetailInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.rejected',
      targetType: 'KOT',
      targetId: kotId,
      status: 'SUCCESS',
      metadata: {
        kotNumber: updated.kotNumber,
        orderId: updated.orderId,
        reason: dto.reason,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.rejected', {
      kotId: updated.id,
      kotNumber: updated.kotNumber,
      status: updated.status,
      rejectReason: updated.rejectReason,
      outletId: updated.outletId,
      stationCode: updated.stationCode,
      updatedAt: updated.updatedAt,
    });

    return toKotResponse(updated);
  }

  async refireKot(
    kotId: string,
    dto: RefireKotDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KotResponseDto> {
    const existing = await this.getKotOrThrow(this.prisma, kotId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== KotStatus.REJECTED) {
      throw new ConflictException(
        `Only REJECTED KOTs can be refired (current status: ${existing.status})`,
      );
    }

    if (NON_KOT_SENDABLE_ORDER_STATUSES.includes(existing.order.status)) {
      throw new ConflictException(
        `Cannot refire KOT for order in status '${existing.order.status}'`,
      );
    }

    const activeItems = existing.items.filter((i) => i.status !== OrderItemStatus.CANCELLED);
    let targetItemIds: string[];

    if (dto.itemIds && dto.itemIds.length > 0) {
      const requested = Array.from(new Set(dto.itemIds));
      const allowed = new Set(activeItems.map((i) => i.id));
      for (const reqId of requested) {
        if (!allowed.has(reqId)) {
          throw new BadRequestException(
            `Order item '${reqId}' does not belong to the rejected KOT`,
          );
        }
      }
      targetItemIds = requested;
    } else {
      targetItemIds = activeItems.map((i) => i.id);
    }

    if (targetItemIds.length === 0) {
      throw new BadRequestException('Rejected KOT has no active items available to refire');
    }

    const now = new Date();
    const refired = await this.prisma.$transaction(async (tx) => {
      const kotNumber = await this.generateNextKotNumber(tx, existing.outletId);

      const newKot = await tx.kot.create({
        data: {
          orderId: existing.orderId,
          outletId: existing.outletId,
          kotNumber,
          status: KotStatus.SENT,
          stationCode: dto.stationCode ?? existing.stationCode,
          sentAt: now,
          refiredFromKotId: existing.id,
          createdById: actor.id,
        },
      });

      await tx.orderItem.updateMany({
        where: { id: { in: targetItemIds } },
        data: {
          kotId: newKot.id,
          status: OrderItemStatus.SENT_TO_KITCHEN,
        },
      });

      return tx.kot.findUniqueOrThrow({
        where: { id: newKot.id },
        include: kotDetailInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.order.businessId,
      outletId: existing.outletId,
      action: 'kot.refired',
      targetType: 'KOT',
      targetId: refired.id,
      status: 'SUCCESS',
      metadata: {
        refiredFromKotId: existing.id,
        kotNumber: refired.kotNumber,
        orderId: refired.orderId,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('kot.refired', {
      kotId: refired.id,
      kotNumber: refired.kotNumber,
      status: refired.status,
      refiredFromKotId: existing.id,
      outletId: refired.outletId,
      stationCode: refired.stationCode,
      updatedAt: refired.updatedAt,
    });

    await this.eventPublisher.publish('kot.created', {
      kotId: refired.id,
      kotNumber: refired.kotNumber,
      outletId: refired.outletId,
      stationCode: refired.stationCode,
      orderId: refired.orderId,
      orderNumber: refired.order.orderNumber,
      orderType: refired.order.orderType,
      tableNumber: refired.order.table?.tableNumber ?? null,
      items: refired.items.map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        categoryId: item.categoryId,
        name: item.name,
        variantName: item.variantName,
        quantity: item.quantity,
      })),
      createdAt: refired.createdAt,
    });

    return toKotResponse(refired);
  }
}
