import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { OrderStatus, PaymentStatus, Prisma, RefundStatus } from '../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../menu/pricing/decimal-money.util.js';
import { ConsolidatedCacheService } from './cache/consolidated-cache.service.js';
import type {
  ConsolidatedDateRangeQueryDto,
  ConsolidatedInventoryQueryDto,
} from './dto/consolidated-query.dto.js';
import type {
  ConsolidatedSalesResponse,
  OutletComparisonItem,
} from './interfaces/consolidated.interface.js';

const ZERO = new Prisma.Decimal('0.00');

interface ResolvedTargetOutlet {
  id: string;
  name: string;
  code: string;
}

@Injectable()
export class ConsolidatedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly cache: ConsolidatedCacheService,
  ) {}

  private parseAndValidateDateRange(fromRaw: string, toRaw: string) {
    const fromStr = fromRaw.slice(0, 10);
    const toStr = toRaw.slice(0, 10);
    const from = new Date(`${fromStr}T00:00:00.000Z`);
    const to = new Date(`${toStr}T23:59:59.999Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      throw new BadRequestException('Invalid date range: from must be earlier than or equal to to');
    }
    return { fromStr, toStr, from, to };
  }

  private async resolveAuthorizedOutlets(
    businessId: string,
    requestedOutletIds: string[] | undefined,
    actor: AuthenticatedUser,
  ): Promise<ResolvedTargetOutlet[]> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    const businessOutlets = await this.prisma.outlet.findMany({
      where: { businessId },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: 'asc' },
    });

    const businessOutletMap = new Map(businessOutlets.map((o) => [o.id, o]));
    const hasBusinessWide = this.tenantAuth.hasBusinessWideAccess(actor, businessId);
    const allowedActorOutletIds = new Set(
      actor.outlets.filter((o) => o.businessId === businessId && o.isActive).map((o) => o.outletId),
    );

    if (requestedOutletIds && requestedOutletIds.length > 0) {
      const resolved: ResolvedTargetOutlet[] = [];
      for (const outletId of requestedOutletIds) {
        const outlet = businessOutletMap.get(outletId);
        if (!outlet) {
          throw new ForbiddenException(
            `Outlet ${outletId} does not belong to business ${businessId}`,
          );
        }
        if (!hasBusinessWide && !allowedActorOutletIds.has(outletId)) {
          throw new ForbiddenException(`Access denied to outlet ${outletId}`);
        }
        resolved.push(outlet);
      }
      return resolved;
    }

    return hasBusinessWide
      ? businessOutlets
      : businessOutlets.filter((o) => allowedActorOutletIds.has(o.id));
  }

  async getSalesSummary(
    businessId: string,
    query: ConsolidatedDateRangeQueryDto,
    actor: AuthenticatedUser,
  ): Promise<ConsolidatedSalesResponse> {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const { fromStr, toStr, from, to } = this.parseAndValidateDateRange(query.from, query.to);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'sales',
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
    });
    const cached = await this.cache.get<Omit<ConsolidatedSalesResponse, 'cached'>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const orders =
      outletIds.length > 0
        ? await this.prisma.order.findMany({
            where: {
              outletId: { in: outletIds },
              status: OrderStatus.COMPLETED,
              createdAt: { gte: from, lte: to },
            },
            select: {
              outletId: true,
              subtotal: true,
              discountAmount: true,
              taxAmount: true,
              serviceCharge: true,
              totalAmount: true,
            },
          })
        : [];

    let grossSales = ZERO;
    let totalDiscounts = ZERO;
    let totalTax = ZERO;
    let serviceCharge = ZERO;
    let netSales = ZERO;

    const outletTotals = new Map<string, { count: number; net: Prisma.Decimal }>();
    for (const o of outlets) {
      outletTotals.set(o.id, { count: 0, net: ZERO });
    }

    for (const ord of orders) {
      grossSales = grossSales.plus(ord.subtotal);
      totalDiscounts = totalDiscounts.plus(ord.discountAmount);
      totalTax = totalTax.plus(ord.taxAmount);
      serviceCharge = serviceCharge.plus(ord.serviceCharge);
      netSales = netSales.plus(ord.totalAmount);

      const entry = outletTotals.get(ord.outletId);
      if (entry) {
        entry.count += 1;
        entry.net = entry.net.plus(ord.totalAmount);
      }
    }

    const avg =
      orders.length > 0
        ? netSales.div(orders.length).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : ZERO;

    const result: Omit<ConsolidatedSalesResponse, 'cached'> = {
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
      totalOrders: orders.length,
      grossSales: formatDecimalMoney(grossSales),
      totalDiscounts: formatDecimalMoney(totalDiscounts),
      totalTax: formatDecimalMoney(totalTax),
      serviceCharge: formatDecimalMoney(serviceCharge),
      netSales: formatDecimalMoney(netSales),
      averageOrderValue: formatDecimalMoney(avg),
      byOutlet: outlets.map((o) => {
        const agg = outletTotals.get(o.id)!;
        return {
          outletId: o.id,
          outletName: o.name,
          ordersCount: agg.count,
          netSales: formatDecimalMoney(agg.net),
        };
      }),
    };

    await this.cache.set(cacheKey, result);
    return { ...result, cached: false };
  }

  async getOrdersSummary(
    businessId: string,
    query: ConsolidatedDateRangeQueryDto,
    actor: AuthenticatedUser,
  ) {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const { fromStr, toStr, from, to } = this.parseAndValidateDateRange(query.from, query.to);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'orders',
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
    });
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const orders =
      outletIds.length > 0
        ? await this.prisma.order.findMany({
            where: {
              outletId: { in: outletIds },
              createdAt: { gte: from, lte: to },
            },
            select: { outletId: true, status: true, orderType: true, totalAmount: true },
          })
        : [];

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const outletCounts = new Map<string, number>();

    for (const o of orders) {
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
      byType[o.orderType] = (byType[o.orderType] ?? 0) + 1;
      outletCounts.set(o.outletId, (outletCounts.get(o.outletId) ?? 0) + 1);
    }

    const payload = {
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
      totalOrders: orders.length,
      byStatus,
      byOrderType: byType,
      byOutlet: outlets.map((o) => ({
        outletId: o.id,
        outletName: o.name,
        ordersCount: outletCounts.get(o.id) ?? 0,
      })),
    };

    await this.cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  }

  async getPaymentsSummary(
    businessId: string,
    query: ConsolidatedDateRangeQueryDto,
    actor: AuthenticatedUser,
  ) {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const { fromStr, toStr, from, to } = this.parseAndValidateDateRange(query.from, query.to);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'payments',
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
    });
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const [payments, refunds] =
      outletIds.length > 0
        ? await Promise.all([
            this.prisma.payment.findMany({
              where: {
                outletId: { in: outletIds },
                status: { notIn: [PaymentStatus.VOIDED, PaymentStatus.FAILED] },
                processedAt: { gte: from, lte: to },
              },
              select: { outletId: true, paymentMethod: true, amount: true },
            }),
            this.prisma.refund.findMany({
              where: {
                outletId: { in: outletIds },
                status: RefundStatus.COMPLETED,
                completedAt: { gte: from, lte: to },
              },
              select: { outletId: true, amount: true },
            }),
          ])
        : [[], []];

    let totalCollected = ZERO;
    let totalRefunded = ZERO;
    const methodTotals = new Map<string, { amount: Prisma.Decimal; count: number }>();

    for (const p of payments) {
      totalCollected = totalCollected.plus(p.amount);
      const cur = methodTotals.get(p.paymentMethod) ?? { amount: ZERO, count: 0 };
      cur.amount = cur.amount.plus(p.amount);
      cur.count += 1;
      methodTotals.set(p.paymentMethod, cur);
    }
    for (const r of refunds) {
      totalRefunded = totalRefunded.plus(r.amount);
    }

    const payload = {
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
      totalTransactions: payments.length,
      totalCollected: formatDecimalMoney(totalCollected),
      totalRefunded: formatDecimalMoney(totalRefunded),
      netCollected: formatDecimalMoney(
        Prisma.Decimal.max(ZERO, totalCollected.minus(totalRefunded)),
      ),
      byMethod: Array.from(methodTotals.entries()).map(([method, stats]) => ({
        paymentMethod: method,
        count: stats.count,
        amount: formatDecimalMoney(stats.amount),
      })),
    };

    await this.cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  }

  async getInventorySummary(
    businessId: string,
    query: ConsolidatedInventoryQueryDto,
    actor: AuthenticatedUser,
  ) {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'inventory',
      businessId,
      outletIds,
    });
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const [balances, openAlerts] =
      outletIds.length > 0
        ? await Promise.all([
            this.prisma.stockBalance.findMany({
              where: { outletId: { in: outletIds } },
              select: { outletId: true, ingredientId: true, currentQty: true },
            }),
            this.prisma.stockAlert.findMany({
              where: { outletId: { in: outletIds }, isAcknowledged: false },
              select: { outletId: true, alertType: true },
            }),
          ])
        : [[], []];

    const outletStats = new Map<
      string,
      { trackedItems: number; totalQty: Prisma.Decimal; alerts: number }
    >();
    for (const o of outlets) {
      outletStats.set(o.id, { trackedItems: 0, totalQty: ZERO, alerts: 0 });
    }
    for (const b of balances) {
      const st = outletStats.get(b.outletId);
      if (st) {
        st.trackedItems += 1;
        st.totalQty = st.totalQty.plus(b.currentQty);
      }
    }
    for (const a of openAlerts) {
      const st = outletStats.get(a.outletId);
      if (st) st.alerts += 1;
    }

    const payload = {
      businessId,
      outletIds,
      totalTrackedBalances: balances.length,
      unacknowledgedAlertsCount: openAlerts.length,
      byOutlet: outlets.map((o) => {
        const st = outletStats.get(o.id)!;
        return {
          outletId: o.id,
          outletName: o.name,
          trackedItems: st.trackedItems,
          totalQty: formatDecimalMoney(st.totalQty),
          unacknowledgedAlerts: st.alerts,
        };
      }),
    };

    await this.cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  }

  async getStaffSummary(
    businessId: string,
    query: ConsolidatedDateRangeQueryDto,
    actor: AuthenticatedUser,
  ) {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const { fromStr, toStr, from, to } = this.parseAndValidateDateRange(query.from, query.to);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'staff',
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
    });
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const [profiles, attendances, shifts] =
      outletIds.length > 0
        ? await Promise.all([
            this.prisma.staffProfile.findMany({
              where: { outletId: { in: outletIds }, isActive: true },
              select: { outletId: true },
            }),
            this.prisma.staffAttendance.findMany({
              where: { outletId: { in: outletIds }, attendanceDate: { gte: from, lte: to } },
              select: { outletId: true, status: true, workMinutes: true, overtimeMinutes: true },
            }),
            this.prisma.cashierShift.findMany({
              where: { outletId: { in: outletIds }, openedAt: { gte: from, lte: to } },
              select: { outletId: true },
            }),
          ])
        : [[], [], []];

    let totalWorkMinutes = 0;
    let totalOvertimeMinutes = 0;
    const statusCounts: Record<string, number> = {};
    for (const att of attendances) {
      totalWorkMinutes += att.workMinutes;
      totalOvertimeMinutes += att.overtimeMinutes;
      statusCounts[att.status] = (statusCounts[att.status] ?? 0) + 1;
    }

    const payload = {
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
      activeStaffCount: profiles.length,
      attendanceRecords: attendances.length,
      cashierShiftsCount: shifts.length,
      totalWorkMinutes,
      totalOvertimeMinutes,
      byStatus: statusCounts,
    };

    await this.cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  }

  async getOutletComparison(
    businessId: string,
    query: ConsolidatedDateRangeQueryDto,
    actor: AuthenticatedUser,
  ) {
    const outlets = await this.resolveAuthorizedOutlets(businessId, query.outletIds, actor);
    const { fromStr, toStr, from, to } = this.parseAndValidateDateRange(query.from, query.to);
    const outletIds = outlets.map((o) => o.id);

    const cacheKey = this.cache.buildKey({
      endpoint: 'outlet-comparison',
      businessId,
      from: fromStr,
      to: toStr,
      outletIds,
    });
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const [orders, payments, refunds, alerts, attendances] =
      outletIds.length > 0
        ? await Promise.all([
            this.prisma.order.findMany({
              where: { outletId: { in: outletIds }, createdAt: { gte: from, lte: to } },
              select: { outletId: true, status: true, totalAmount: true },
            }),
            this.prisma.payment.findMany({
              where: {
                outletId: { in: outletIds },
                status: { notIn: [PaymentStatus.VOIDED, PaymentStatus.FAILED] },
                processedAt: { gte: from, lte: to },
              },
              select: { outletId: true, amount: true },
            }),
            this.prisma.refund.findMany({
              where: {
                outletId: { in: outletIds },
                status: RefundStatus.COMPLETED,
                completedAt: { gte: from, lte: to },
              },
              select: { outletId: true, amount: true },
            }),
            this.prisma.stockAlert.findMany({
              where: { outletId: { in: outletIds }, isAcknowledged: false },
              select: { outletId: true },
            }),
            this.prisma.staffAttendance.findMany({
              where: { outletId: { in: outletIds }, attendanceDate: { gte: from, lte: to } },
              select: { outletId: true, workMinutes: true },
            }),
          ])
        : [[], [], [], [], []];

    const comparison: OutletComparisonItem[] = outlets
      .map((outlet) => {
        const outletOrders = orders.filter((o) => o.outletId === outlet.id);
        const completed = outletOrders.filter((o) => o.status === OrderStatus.COMPLETED);
        const netSales = completed.reduce((acc, o) => acc.plus(o.totalAmount), ZERO);
        const avg =
          completed.length > 0
            ? netSales.div(completed.length).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            : ZERO;
        const paid = payments
          .filter((p) => p.outletId === outlet.id)
          .reduce((acc, p) => acc.plus(p.amount), ZERO);
        const refunded = refunds
          .filter((r) => r.outletId === outlet.id)
          .reduce((acc, r) => acc.plus(r.amount), ZERO);
        const alertCount = alerts.filter((a) => a.outletId === outlet.id).length;
        const workMins = attendances
          .filter((a) => a.outletId === outlet.id)
          .reduce((acc, a) => acc + a.workMinutes, 0);

        return {
          outletId: outlet.id,
          outletName: outlet.name,
          outletCode: outlet.code,
          orderCount: outletOrders.length,
          completedOrdersCount: completed.length,
          netSales: formatDecimalMoney(netSales),
          averageOrderValue: formatDecimalMoney(avg),
          paymentsCollected: formatDecimalMoney(paid),
          refundsCompleted: formatDecimalMoney(refunded),
          unacknowledgedAlerts: alertCount,
          attendanceWorkMinutes: workMins,
        };
      })
      .sort((a, b) => Number.parseFloat(b.netSales) - Number.parseFloat(a.netSales));

    const payload = {
      businessId,
      from: fromStr,
      to: toStr,
      outlets: comparison,
    };

    await this.cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  }
}
