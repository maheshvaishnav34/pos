import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  BusinessDateStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ShiftStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CloseDayDto,
  DayEndHistoryQueryDto,
  LockDayDto,
  ReopenDayDto,
} from '../dto/day-end.dto.js';
import { formatIsoDateOnly, parseBusinessDateInput } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

function serializeBusinessDate(record: {
  id: string;
  outletId: string;
  businessDate: Date;
  status: BusinessDateStatus;
  openedById: string | null;
  closedById: string | null;
  closedAt: Date | null;
  lockedById: string | null;
  lockedAt: Date | null;
  cashVariance: Prisma.Decimal | null;
  closingSummary: Prisma.JsonValue | null;
  reopenedById: string | null;
  reopenedAt: Date | null;
  reopenReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...record,
    businessDate: formatIsoDateOnly(record.businessDate),
    cashVariance: record.cashVariance ? formatDecimalMoney(record.cashVariance) : null,
  };
}

@Injectable()
export class DayEndService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  private async getOutletOrThrow(outletId: string) {
    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: {
        id: true,
        businessId: true,
        timezone: true,
        settings: { select: { timezone: true } },
      },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }
    return outlet;
  }

  async getCurrent(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletOrThrow(outletId);
    const timezone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
    const targetDate = parseBusinessDateInput(undefined, timezone);

    let record = await this.prisma.businessDate.findUnique({
      where: {
        outletId_businessDate: { outletId, businessDate: targetDate },
      },
    });

    if (!record) {
      record = await this.prisma.businessDate.create({
        data: {
          outletId,
          businessDate: targetDate,
          status: BusinessDateStatus.OPEN,
          openedById: actor.id,
        },
      });
    }

    return serializeBusinessDate(record);
  }

  async closeDay(
    outletId: string,
    dto: CloseDayDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletOrThrow(outletId);
    const timezone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
    const targetDate = parseBusinessDateInput(dto.businessDate, timezone);
    const dateKey = formatIsoDateOnly(targetDate);

    const openShiftsCount = await this.prisma.cashierShift.count({
      where: { outletId, status: ShiftStatus.OPEN },
    });
    if (openShiftsCount > 0) {
      throw new ConflictException(
        `Cannot close business day while ${openShiftsCount} cashier shift(s) remain OPEN`,
      );
    }

    const existing = await this.prisma.businessDate.findUnique({
      where: { outletId_businessDate: { outletId, businessDate: targetDate } },
    });

    if (existing && existing.status !== BusinessDateStatus.OPEN) {
      throw new ConflictException(
        `Business date ${dateKey} is already in status ${existing.status}`,
      );
    }

    const dayStart = new Date(`${dateKey}T00:00:00.000Z`);
    const dayEnd = new Date(`${dateKey}T23:59:59.999Z`);

    const [orders, payments, refunds, closedShifts] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          outletId,
          status: OrderStatus.COMPLETED,
          createdAt: { gte: dayStart, lte: dayEnd },
        },
        select: { totalAmount: true, taxAmount: true, discountAmount: true },
      }),
      this.prisma.payment.findMany({
        where: {
          outletId,
          status: { notIn: [PaymentStatus.VOIDED, PaymentStatus.FAILED] },
          processedAt: { gte: dayStart, lte: dayEnd },
        },
        select: { amount: true },
      }),
      this.prisma.refund.findMany({
        where: {
          outletId,
          status: RefundStatus.COMPLETED,
          completedAt: { gte: dayStart, lte: dayEnd },
        },
        select: { amount: true },
      }),
      this.prisma.cashierShift.findMany({
        where: {
          outletId,
          status: ShiftStatus.CLOSED,
          closedAt: { gte: dayStart, lte: dayEnd },
        },
        select: { variance: true },
      }),
    ]);

    let netSales = ZERO;
    let totalTax = ZERO;
    let totalDiscount = ZERO;
    for (const o of orders) {
      netSales = netSales.plus(o.totalAmount);
      totalTax = totalTax.plus(o.taxAmount);
      totalDiscount = totalDiscount.plus(o.discountAmount);
    }

    let totalCollected = ZERO;
    for (const p of payments) {
      totalCollected = totalCollected.plus(p.amount);
    }

    let totalRefunded = ZERO;
    for (const r of refunds) {
      totalRefunded = totalRefunded.plus(r.amount);
    }

    let computedVariance = ZERO;
    for (const s of closedShifts) {
      if (s.variance) {
        computedVariance = computedVariance.plus(s.variance);
      }
    }

    const finalVariance =
      dto.cashVariance !== undefined
        ? new Prisma.Decimal(dto.cashVariance).toDecimalPlaces(2)
        : computedVariance;

    const closingSummary: Prisma.InputJsonValue = {
      businessDate: dateKey,
      completedOrdersCount: orders.length,
      netSales: formatDecimalMoney(netSales),
      totalTax: formatDecimalMoney(totalTax),
      totalDiscount: formatDecimalMoney(totalDiscount),
      totalCollected: formatDecimalMoney(totalCollected),
      totalRefunded: formatDecimalMoney(totalRefunded),
      closedShiftsCount: closedShifts.length,
      notes: dto.notes ?? null,
    };

    const now = new Date();
    const updated = existing
      ? await this.prisma.businessDate.update({
          where: { id: existing.id },
          data: {
            status: BusinessDateStatus.CLOSED,
            closedById: actor.id,
            closedAt: now,
            cashVariance: finalVariance,
            closingSummary,
          },
        })
      : await this.prisma.businessDate.create({
          data: {
            outletId,
            businessDate: targetDate,
            status: BusinessDateStatus.CLOSED,
            openedById: actor.id,
            closedById: actor.id,
            closedAt: now,
            cashVariance: finalVariance,
            closingSummary,
          },
        });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'day_end.closed',
      targetType: 'BUSINESS_DATE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        businessDate: dateKey,
        cashVariance: formatDecimalMoney(finalVariance),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    this.eventEmitter?.emit('day_end.closed', {
      businessDateId: updated.id,
      outletId,
      businessDate: dateKey,
      status: updated.status,
      closedAt: now,
    });

    return serializeBusinessDate(updated);
  }

  async lockDay(
    outletId: string,
    dto: LockDayDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletOrThrow(outletId);
    const timezone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
    const targetDate = parseBusinessDateInput(dto.businessDate, timezone);
    const dateKey = formatIsoDateOnly(targetDate);

    const existing = await this.prisma.businessDate.findUnique({
      where: { outletId_businessDate: { outletId, businessDate: targetDate } },
    });

    if (!existing) {
      throw new NotFoundException(`Business date ${dateKey} record not found`);
    }
    if (existing.status !== BusinessDateStatus.CLOSED) {
      throw new ConflictException(
        `Only CLOSED business dates can be locked (current status: ${existing.status})`,
      );
    }

    const updated = await this.prisma.businessDate.update({
      where: { id: existing.id },
      data: {
        status: BusinessDateStatus.LOCKED,
        lockedById: actor.id,
        lockedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'day_end.locked',
      targetType: 'BUSINESS_DATE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { businessDate: dateKey },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return serializeBusinessDate(updated);
  }

  async reopenDay(
    outletId: string,
    dto: ReopenDayDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletOrThrow(outletId);
    const timezone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
    const targetDate = parseBusinessDateInput(dto.businessDate, timezone);
    const dateKey = formatIsoDateOnly(targetDate);

    const existing = await this.prisma.businessDate.findUnique({
      where: { outletId_businessDate: { outletId, businessDate: targetDate } },
    });

    if (!existing) {
      throw new NotFoundException(`Business date ${dateKey} record not found`);
    }
    if (existing.status === BusinessDateStatus.OPEN) {
      throw new ConflictException(`Business date ${dateKey} is already OPEN`);
    }

    const updated = await this.prisma.businessDate.update({
      where: { id: existing.id },
      data: {
        status: BusinessDateStatus.OPEN,
        reopenedById: actor.id,
        reopenedAt: new Date(),
        reopenReason: dto.reason,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'day_end.reopened',
      targetType: 'BUSINESS_DATE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { businessDate: dateKey, reason: dto.reason },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return serializeBusinessDate(updated);
  }

  async getHistory(outletId: string, query: DayEndHistoryQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.businessDate.findMany({
        where: { outletId },
        orderBy: { businessDate: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.businessDate.count({ where: { outletId } }),
    ]);

    return {
      items: items.map((item) => serializeBusinessDate(item)),
      total,
      page,
      limit,
    };
  }

  /**
   * Used by OrdersService before creating a new order.
   * Rejects with 409 Conflict if the outlet's current business date is LOCKED.
   */
  async assertBusinessDateOpenForOrders(outletId: string, timezone = 'UTC'): Promise<void> {
    const repo = (this.prisma as unknown as { businessDate?: PrismaService['businessDate'] })
      .businessDate;
    if (!repo || typeof repo.findUnique !== 'function') {
      return;
    }
    const targetDate = parseBusinessDateInput(undefined, timezone);
    const record = await repo.findUnique({
      where: { outletId_businessDate: { outletId, businessDate: targetDate } },
      select: { status: true, businessDate: true },
    });
    if (record && record.status === BusinessDateStatus.LOCKED) {
      throw new ConflictException(
        `Business date ${formatIsoDateOnly(record.businessDate)} is LOCKED; reopen before creating orders`,
      );
    }
  }
}
