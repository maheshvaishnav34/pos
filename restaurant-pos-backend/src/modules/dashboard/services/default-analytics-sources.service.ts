import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  OrderItemStatus,
  OrderStatus,
  PaymentStatus,
  RefundStatus,
} from '../../../generated/prisma/enums.js';
import type {
  AnalyticsScopeFilter,
  DailySalesBucketRecord,
  MenuAnalyticsPort,
  OrderAnalyticsPort,
  OrderStatusBreakdownRecord,
  OrderSummaryAggregate,
  OutletSalesAggregateRecord,
  PaginatedRecentOrdersSourceResult,
  PaymentAnalyticsPort,
  RecentOrdersSourceQuery,
  RevenueAggregateRecord,
  TopProductRecord,
  TopProductsSourceQuery,
} from '../interfaces/analytics-source.interface.js';

const PENDING_PIPELINE_STATUSES = new Set<OrderStatus>([
  OrderStatus.DRAFT,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.SERVED,
]);

function formatLocalDate(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

@Injectable()
export class DefaultOrderAnalyticsSource implements OrderAnalyticsPort {
  constructor(private readonly prisma: PrismaService) {}

  isAvailable(): boolean {
    const delegate = (this.prisma as unknown as { order?: { findMany?: unknown } })?.order;
    return Boolean(delegate && typeof delegate.findMany === 'function');
  }

  async getSummaryMetrics(filter: AnalyticsScopeFilter): Promise<OrderSummaryAggregate | null> {
    if (!this.isAvailable() || filter.outletIds.length === 0) {
      return this.isAvailable()
        ? {
            totalSales: 0,
            grossSales: 0,
            netSales: 0,
            totalOrders: 0,
            completedOrders: 0,
            pendingOrders: 0,
            cancelledOrders: 0,
            totalTaxCollected: 0,
            isComplete: true,
          }
        : null;
    }

    const orders = await this.prisma.order.findMany({
      where: {
        businessId: { in: filter.businessIds },
        outletId: { in: filter.outletIds },
        createdAt: { gte: filter.startDate, lte: filter.endDate },
      },
      select: {
        status: true,
        subtotal: true,
        discountAmount: true,
        taxAmount: true,
        totalAmount: true,
      },
    });

    const nonVoided = orders.filter((o) => o.status !== OrderStatus.VOIDED);
    const completed = nonVoided.filter((o) => o.status === OrderStatus.COMPLETED);

    return {
      totalSales: completed.reduce((sum, o) => sum + Number(o.totalAmount), 0),
      grossSales: completed.reduce((sum, o) => sum + Number(o.subtotal), 0),
      netSales: completed.reduce(
        (sum, o) => sum + (Number(o.subtotal) - Number(o.discountAmount)),
        0,
      ),
      totalOrders: nonVoided.length,
      completedOrders: completed.length,
      pendingOrders: nonVoided.filter((o) => PENDING_PIPELINE_STATUSES.has(o.status)).length,
      cancelledOrders: nonVoided.filter((o) => o.status === OrderStatus.CANCELLED).length,
      totalTaxCollected: completed.reduce((sum, o) => sum + Number(o.taxAmount), 0),
      isComplete: true,
    };
  }

  async getDailySalesBuckets(
    filter: AnalyticsScopeFilter,
  ): Promise<DailySalesBucketRecord[] | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (filter.outletIds.length === 0) {
      return [];
    }

    const completed = await this.prisma.order.findMany({
      where: {
        businessId: { in: filter.businessIds },
        outletId: { in: filter.outletIds },
        status: OrderStatus.COMPLETED,
        createdAt: { gte: filter.startDate, lte: filter.endDate },
      },
      select: {
        totalAmount: true,
        createdAt: true,
      },
    });

    const buckets = new Map<string, { sales: number; orderCount: number }>();
    for (const order of completed) {
      const localDate = formatLocalDate(order.createdAt, filter.timezone);
      const entry = buckets.get(localDate) ?? { sales: 0, orderCount: 0 };
      entry.sales += Number(order.totalAmount);
      entry.orderCount += 1;
      buckets.set(localDate, entry);
    }

    return Array.from(buckets.entries()).map(([localDate, vals]) => ({
      localDate,
      sales: vals.sales,
      orderCount: vals.orderCount,
    }));
  }

  async getOrderStatusBreakdown(
    filter: AnalyticsScopeFilter,
  ): Promise<OrderStatusBreakdownRecord[] | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (filter.outletIds.length === 0) {
      return [];
    }

    const orders = await this.prisma.order.findMany({
      where: {
        businessId: { in: filter.businessIds },
        outletId: { in: filter.outletIds },
        createdAt: { gte: filter.startDate, lte: filter.endDate },
      },
      select: { status: true },
    });

    const counts = new Map<string, number>();
    for (const order of orders) {
      counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
    }

    return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
  }

  async getOutletSalesAggregates(
    filter: AnalyticsScopeFilter,
  ): Promise<OutletSalesAggregateRecord[] | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (filter.outletIds.length === 0) {
      return [];
    }

    const completed = await this.prisma.order.findMany({
      where: {
        businessId: { in: filter.businessIds },
        outletId: { in: filter.outletIds },
        status: OrderStatus.COMPLETED,
        createdAt: { gte: filter.startDate, lte: filter.endDate },
      },
      select: {
        outletId: true,
        totalAmount: true,
      },
    });

    const byOutlet = new Map<string, { sales: number; orderCount: number }>();
    for (const order of completed) {
      const cur = byOutlet.get(order.outletId) ?? { sales: 0, orderCount: 0 };
      cur.sales += Number(order.totalAmount);
      cur.orderCount += 1;
      byOutlet.set(order.outletId, cur);
    }

    return Array.from(byOutlet.entries()).map(([outletId, vals]) => ({
      outletId,
      sales: vals.sales,
      orderCount: vals.orderCount,
    }));
  }

  async getRecentOrders(
    query: RecentOrdersSourceQuery,
  ): Promise<PaginatedRecentOrdersSourceResult | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (query.outletIds.length === 0) {
      return { items: [], total: 0 };
    }

    const where = {
      businessId: { in: query.businessIds },
      outletId: { in: query.outletIds },
      createdAt: { gte: query.startDate, lte: query.endDate },
      ...(query.status && Object.values(OrderStatus).includes(query.status as OrderStatus)
        ? { status: query.status as OrderStatus }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          outlet: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        orderNumber: row.orderNumber,
        businessId: row.businessId,
        outletId: row.outletId,
        outletName: row.outlet.name,
        status: row.status,
        totalAmount: Number(row.totalAmount),
        taxAmount: Number(row.taxAmount),
        discountAmount: Number(row.discountAmount),
        paymentStatus:
          Number(row.balanceDue) <= 0 && Number(row.paidAmount) > 0
            ? 'PAID'
            : Number(row.paidAmount) > 0
              ? 'PARTIALLY_PAID'
              : null,
        createdAt: row.createdAt,
      })),
    };
  }
}

@Injectable()
export class DefaultPaymentAnalyticsSource implements PaymentAnalyticsPort {
  constructor(private readonly prisma: PrismaService) {}

  isAvailable(): boolean {
    const delegate = (this.prisma as unknown as { payment?: { findMany?: unknown } })?.payment;
    return Boolean(delegate && typeof delegate.findMany === 'function');
  }

  async getRevenueMetrics(filter: AnalyticsScopeFilter): Promise<RevenueAggregateRecord | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (filter.outletIds.length === 0) {
      return {
        grossSales: 0,
        discounts: 0,
        taxes: 0,
        refunds: 0,
        netSales: 0,
        paymentMethodBreakdown: [],
        isComplete: true,
      };
    }

    const [orders, payments, refundRows] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          businessId: { in: filter.businessIds },
          outletId: { in: filter.outletIds },
          status: OrderStatus.COMPLETED,
          createdAt: { gte: filter.startDate, lte: filter.endDate },
        },
        select: {
          subtotal: true,
          discountAmount: true,
          taxAmount: true,
        },
      }),
      this.prisma.payment.findMany({
        where: {
          outletId: { in: filter.outletIds },
          status: {
            in: [PaymentStatus.COMPLETED, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED],
          },
          processedAt: { gte: filter.startDate, lte: filter.endDate },
        },
        select: {
          paymentMethod: true,
          amount: true,
        },
      }),
      this.prisma.refund.findMany({
        where: {
          outletId: { in: filter.outletIds },
          status: { in: [RefundStatus.APPROVED, RefundStatus.COMPLETED] },
          requestedAt: { gte: filter.startDate, lte: filter.endDate },
        },
        select: {
          amount: true,
        },
      }),
    ]);

    const grossSales = orders.reduce((sum, o) => sum + Number(o.subtotal), 0);
    const discounts = orders.reduce((sum, o) => sum + Number(o.discountAmount), 0);
    const taxes = orders.reduce((sum, o) => sum + Number(o.taxAmount), 0);
    const refunds = refundRows.reduce((sum, r) => sum + Number(r.amount), 0);
    const netSales = Math.max(0, grossSales - discounts - refunds);

    const breakdownMap = new Map<string, { amount: number; transactionCount: number }>();
    for (const payment of payments) {
      const entry = breakdownMap.get(payment.paymentMethod) ?? { amount: 0, transactionCount: 0 };
      entry.amount += Number(payment.amount);
      entry.transactionCount += 1;
      breakdownMap.set(payment.paymentMethod, entry);
    }

    return {
      grossSales,
      discounts,
      taxes,
      refunds,
      netSales,
      paymentMethodBreakdown: Array.from(breakdownMap.entries()).map(([method, vals]) => ({
        method,
        amount: vals.amount,
        transactionCount: vals.transactionCount,
      })),
      isComplete: true,
    };
  }
}

@Injectable()
export class DefaultMenuAnalyticsSource implements MenuAnalyticsPort {
  constructor(private readonly prisma: PrismaService) {}

  isAvailable(): boolean {
    const delegate = (this.prisma as unknown as { orderItem?: { findMany?: unknown } })?.orderItem;
    return Boolean(delegate && typeof delegate.findMany === 'function');
  }

  async getTopProducts(query: TopProductsSourceQuery): Promise<TopProductRecord[] | null> {
    if (!this.isAvailable()) {
      return null;
    }
    if (query.outletIds.length === 0) {
      return [];
    }

    const orderItems = await this.prisma.orderItem.findMany({
      where: {
        status: { not: OrderItemStatus.CANCELLED },
        order: {
          businessId: { in: query.businessIds },
          outletId: { in: query.outletIds },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.VOIDED] },
          createdAt: { gte: query.startDate, lte: query.endDate },
        },
      },
      include: {
        menuItem: {
          include: {
            category: { select: { name: true } },
          },
        },
      },
    });

    const grouped = new Map<string, TopProductRecord>();
    for (const item of orderItems) {
      const cur = grouped.get(item.menuItemId) ?? {
        productId: item.menuItemId,
        productName: item.name,
        categoryName: item.menuItem?.category?.name ?? null,
        quantitySold: 0,
        salesAmount: 0,
      };
      cur.quantitySold += item.quantity;
      cur.salesAmount += Number(item.lineTotal);
      grouped.set(item.menuItemId, cur);
    }

    return Array.from(grouped.values())
      .sort((a, b) => b.quantitySold - a.quantitySold || b.salesAmount - a.salesAmount)
      .slice(0, query.limit);
  }
}
