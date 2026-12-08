import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { OrderStatus, OrderType, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type {
  AcceptOnlineOrderDto,
  CreateAggregatorPayoutDto,
  ListOnlineOrdersQueryDto,
  ReconciliationQueryDto,
  RejectOnlineOrderDto,
  UpdateDeliveryStatusDto,
} from './dto/online-orders.dto.js';

const HUNDRED = new Prisma.Decimal('100');

@Injectable()
export class OnlineOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listOnlineOrders(
    outletId: string,
    query: ListOnlineOrdersQueryDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      outletId,
      OR: [
        { orderType: { in: [OrderType.DELIVERY, OrderType.QR_ORDER, OrderType.PHONE_ORDER] } },
        { aggregatorPlatform: { not: null } },
      ],
      ...(query.platform ? { aggregatorPlatform: query.platform } : {}),
      ...(query.deliveryStatus ? { deliveryStatus: query.deliveryStatus } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { items: true, channel: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async acceptOnlineOrder(
    orderId: string,
    dto: AcceptOnlineOrderDto,
    actor: AuthenticatedUser,
    meta?: RequestMetadata,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Online order not found');

    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.VOIDED) {
      throw new BadRequestException('Cannot accept a cancelled or voided order');
    }

    const prepMinutes = dto.prepMinutes ?? 25;
    const promisedAt = new Date(Date.now() + prepMinutes * 60_000);
    const commissionPct = dto.aggregatorCommissionPercent
      ? new Prisma.Decimal(dto.aggregatorCommissionPercent)
      : order.aggregatorCommissionPercent;
    const commissionAmt = order.totalAmount.mul(commissionPct).div(HUNDRED).toDecimalPlaces(2);
    const netOrderValue = order.totalAmount.sub(commissionAmt).toDecimalPlaces(2);

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: order.status === OrderStatus.DRAFT ? OrderStatus.CONFIRMED : order.status,
        confirmedAt: order.confirmedAt ?? new Date(),
        prepMinutes,
        promisedAt,
        deliveryStatus: 'ACCEPTED',
        aggregatorCommissionPercent: commissionPct,
        aggregatorCommissionAmount: commissionAmt,
        netOrderValue,
      },
      include: { items: true, channel: true },
    });

    await this.auditService.log({
      businessId: order.businessId,
      outletId: order.outletId,
      actorUserId: actor.id,
      action: 'online_order.accepted',
      targetType: 'Order',
      targetId: order.id,
      status: 'SUCCESS',
      metadata: { prepMinutes, commissionAmt: commissionAmt.toFixed(2) },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    this.eventEmitter.emit('order.status_changed', {
      orderId: order.id,
      outletId: order.outletId,
      status: updated.status,
      deliveryStatus: updated.deliveryStatus,
    });

    return updated;
  }

  async rejectOnlineOrder(
    orderId: string,
    dto: RejectOnlineOrderDto,
    actor: AuthenticatedUser,
    meta?: RequestMetadata,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Online order not found');

    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelReason: dto.reason,
        deliveryStatus: 'CANCELLED',
      },
      include: { items: true },
    });

    await this.auditService.log({
      businessId: order.businessId,
      outletId: order.outletId,
      actorUserId: actor.id,
      action: 'online_order.rejected',
      targetType: 'Order',
      targetId: order.id,
      status: 'SUCCESS',
      metadata: { reason: dto.reason },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return updated;
  }

  async updateDeliveryStatus(
    orderId: string,
    dto: UpdateDeliveryStatusDto,
    actor: AuthenticatedUser,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Online order not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    const nextOrderStatus =
      dto.deliveryStatus === 'DELIVERED'
        ? OrderStatus.COMPLETED
        : dto.deliveryStatus === 'PREPARING'
          ? OrderStatus.PREPARING
          : dto.deliveryStatus === 'READY_FOR_PICKUP'
            ? OrderStatus.READY
            : order.status;

    return this.prisma.order.update({
      where: { id: order.id },
      data: {
        deliveryStatus: dto.deliveryStatus,
        status: nextOrderStatus,
        ...(dto.deliveryStatus === 'DELIVERED' ? { completedAt: new Date() } : {}),
      },
      include: { items: true },
    });
  }

  async getReconciliation(
    businessId: string,
    query: ReconciliationQueryDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const where: Prisma.OrderWhereInput = {
      businessId,
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.VOIDED] },
      OR: [
        { aggregatorPlatform: { not: null } },
        { orderType: { in: [OrderType.DELIVERY, OrderType.QR_ORDER] } },
      ],
      ...(query.platform ? { aggregatorPlatform: query.platform } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };

    const [orders, payouts] = await Promise.all([
      this.prisma.order.findMany({
        where,
        select: {
          id: true,
          aggregatorPlatform: true,
          orderType: true,
          totalAmount: true,
          discountAmount: true,
          deliveryFee: true,
          aggregatorCommissionAmount: true,
          netOrderValue: true,
        },
      }),
      this.prisma.aggregatorPayout.findMany({
        where: {
          businessId,
          ...(query.platform ? { platform: query.platform } : {}),
        },
        orderBy: { periodEnd: 'desc' },
        take: 50,
      }),
    ]);

    const byPlatformMap = new Map<
      string,
      {
        platform: string;
        ordersCount: number;
        grossSales: Prisma.Decimal;
        commissionTotal: Prisma.Decimal;
        discountTotal: Prisma.Decimal;
        netReceivable: Prisma.Decimal;
      }
    >();

    for (const o of orders) {
      const key = o.aggregatorPlatform ?? o.orderType;
      const entry = byPlatformMap.get(key) ?? {
        platform: key,
        ordersCount: 0,
        grossSales: new Prisma.Decimal(0),
        commissionTotal: new Prisma.Decimal(0),
        discountTotal: new Prisma.Decimal(0),
        netReceivable: new Prisma.Decimal(0),
      };
      entry.ordersCount += 1;
      entry.grossSales = entry.grossSales.add(o.totalAmount);
      entry.commissionTotal = entry.commissionTotal.add(o.aggregatorCommissionAmount);
      entry.discountTotal = entry.discountTotal.add(o.discountAmount);
      const net = o.netOrderValue.gt(0)
        ? o.netOrderValue
        : o.totalAmount.sub(o.aggregatorCommissionAmount);
      entry.netReceivable = entry.netReceivable.add(net);
      byPlatformMap.set(key, entry);
    }

    return {
      platforms: Array.from(byPlatformMap.values()).map((p) => ({
        platform: p.platform,
        ordersCount: p.ordersCount,
        grossSales: p.grossSales.toFixed(2),
        commissionTotal: p.commissionTotal.toFixed(2),
        discountTotal: p.discountTotal.toFixed(2),
        netReceivable: p.netReceivable.toFixed(2),
      })),
      payouts,
    };
  }

  async createPayout(
    businessId: string,
    dto: CreateAggregatorPayoutDto,
    actor: AuthenticatedUser,
    meta?: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const gross = new Prisma.Decimal(dto.grossSales);
    const commission = new Prisma.Decimal(dto.commissionTotal);
    const discountFunded = new Prisma.Decimal(dto.discountFunded ?? '0.00');
    const netReceivable = gross.sub(commission).sub(discountFunded).toDecimalPlaces(2);

    const created = await this.prisma.aggregatorPayout.create({
      data: {
        businessId,
        outletId: dto.outletId ?? null,
        platform: dto.platform.toUpperCase(),
        periodStart: new Date(dto.periodStart),
        periodEnd: new Date(dto.periodEnd),
        grossSales: gross,
        commissionTotal: commission,
        discountFunded,
        netReceivable,
        payoutReference: dto.payoutReference ?? null,
        status: dto.status ?? 'SETTLED',
        settledAt: dto.status === 'PENDING' ? null : new Date(),
        notes: dto.notes ?? null,
        createdById: actor.id,
      },
    });

    await this.auditService.log({
      businessId,
      outletId: dto.outletId ?? null,
      actorUserId: actor.id,
      action: 'online_order.payout_recorded',
      targetType: 'AggregatorPayout',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { platform: created.platform, netReceivable: netReceivable.toFixed(2) },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return created;
  }
}
