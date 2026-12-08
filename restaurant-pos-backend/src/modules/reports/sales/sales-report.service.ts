import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { OrderItemStatus, OrderStatus, Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

function getHourInTimezone(instant: Date, timezone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'UTC',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const hourStr = formatter.format(instant);
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isNaN(parsed) ? instant.getUTCHours() : parsed % 24;
}

@Injectable()
export class SalesReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getSummary(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        createdAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        status: true,
        subtotal: true,
        discountAmount: true,
        taxAmount: true,
        serviceCharge: true,
        roundingAmount: true,
        deliveryFee: true,
        totalAmount: true,
        paidAmount: true,
        guestCount: true,
      },
    });

    const completedOrders = orders.filter((o) => o.status === OrderStatus.COMPLETED);
    const cancelledOrdersCount = orders.filter((o) => o.status === OrderStatus.CANCELLED).length;
    const voidedOrdersCount = orders.filter((o) => o.status === OrderStatus.VOIDED).length;

    let grossSubtotal = ZERO;
    let totalDiscount = ZERO;
    let totalTax = ZERO;
    let totalServiceCharge = ZERO;
    let totalDeliveryFee = ZERO;
    let netSales = ZERO;
    let totalCollected = ZERO;
    let totalGuests = 0;

    for (const order of completedOrders) {
      grossSubtotal = grossSubtotal.plus(order.subtotal);
      totalDiscount = totalDiscount.plus(order.discountAmount);
      totalTax = totalTax.plus(order.taxAmount);
      totalServiceCharge = totalServiceCharge.plus(order.serviceCharge);
      totalDeliveryFee = totalDeliveryFee.plus(order.deliveryFee);
      netSales = netSales.plus(order.totalAmount);
      totalCollected = totalCollected.plus(order.paidAmount);
      totalGuests += order.guestCount ?? 0;
    }

    const averageOrderValue =
      completedOrders.length > 0
        ? netSales.div(completedOrders.length).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : ZERO;

    return {
      outletId,
      from,
      to,
      totalOrders: orders.length,
      completedOrdersCount: completedOrders.length,
      cancelledOrdersCount,
      voidedOrdersCount,
      totalGuests,
      grossSubtotal: formatDecimalMoney(grossSubtotal),
      totalDiscount: formatDecimalMoney(totalDiscount),
      totalTax: formatDecimalMoney(totalTax),
      totalServiceCharge: formatDecimalMoney(totalServiceCharge),
      totalDeliveryFee: formatDecimalMoney(totalDeliveryFee),
      netSales: formatDecimalMoney(netSales),
      totalCollected: formatDecimalMoney(totalCollected),
      averageOrderValue: formatDecimalMoney(averageOrderValue),
    };
  }

  async getHourly(outletId: string, dateRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(dateRaw, dateRaw);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { timezone: true, settings: { select: { timezone: true } } },
    });
    const timezone = outlet?.settings?.timezone ?? outlet?.timezone ?? 'UTC';

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: {
        totalAmount: true,
        createdAt: true,
      },
    });

    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      orderCount: 0,
      netSales: ZERO,
    }));

    for (const order of orders) {
      const hour = getHourInTimezone(order.createdAt, timezone);
      buckets[hour].orderCount += 1;
      buckets[hour].netSales = buckets[hour].netSales.plus(order.totalAmount);
    }

    return {
      outletId,
      date: dateRaw,
      timezone,
      hours: buckets.map((b) => ({
        hour: b.hour,
        label: `${String(b.hour).padStart(2, '0')}:00`,
        orderCount: b.orderCount,
        netSales: formatDecimalMoney(b.netSales),
      })),
    };
  }

  async getByCategory(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        businessId: true,
        items: {
          where: { status: { not: OrderItemStatus.CANCELLED } },
          select: {
            categoryId: true,
            quantity: true,
            lineTotal: true,
          },
        },
      },
    });

    const businessId = orders[0]?.businessId;
    const categories = businessId
      ? await this.prisma.menuCategory.findMany({
          where: { businessId },
          select: { id: true, name: true },
        })
      : [];
    const categoryNameMap = new Map(categories.map((c) => [c.id, c.name]));

    const grouped = new Map<
      string,
      { categoryName: string; quantity: number; revenue: Prisma.Decimal }
    >();
    for (const order of orders) {
      for (const item of order.items) {
        const key = item.categoryId ?? 'UNCATEGORIZED';
        const existing = grouped.get(key) ?? {
          categoryName: item.categoryId
            ? (categoryNameMap.get(item.categoryId) ?? 'Uncategorized')
            : 'Uncategorized',
          quantity: 0,
          revenue: ZERO,
        };
        existing.quantity += item.quantity;
        existing.revenue = existing.revenue.plus(item.lineTotal);
        grouped.set(key, existing);
      }
    }

    return {
      outletId,
      from,
      to,
      categories: Array.from(grouped.entries()).map(([categoryId, data]) => ({
        categoryId: categoryId === 'UNCATEGORIZED' ? null : categoryId,
        categoryName: data.categoryName,
        quantitySold: data.quantity,
        revenue: formatDecimalMoney(data.revenue),
      })),
    };
  }

  async getByItem(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: {
        items: {
          where: { status: { not: OrderItemStatus.CANCELLED } },
          select: {
            menuItemId: true,
            name: true,
            quantity: true,
            lineTotal: true,
          },
        },
      },
    });

    const grouped = new Map<
      string,
      { menuItemId: string; name: string; quantity: number; revenue: Prisma.Decimal }
    >();

    for (const order of orders) {
      for (const item of order.items) {
        const existing = grouped.get(item.menuItemId) ?? {
          menuItemId: item.menuItemId,
          name: item.name,
          quantity: 0,
          revenue: ZERO,
        };
        existing.quantity += item.quantity;
        existing.revenue = existing.revenue.plus(item.lineTotal);
        grouped.set(item.menuItemId, existing);
      }
    }

    const items = Array.from(grouped.values())
      .sort((a, b) => b.revenue.comparedTo(a.revenue))
      .map((entry) => ({
        menuItemId: entry.menuItemId,
        name: entry.name,
        quantitySold: entry.quantity,
        revenue: formatDecimalMoney(entry.revenue),
      }));

    return { outletId, from, to, items };
  }

  async getByChannel(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const orders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.COMPLETED,
        createdAt: { gte: from, lte: to },
      },
      select: {
        orderType: true,
        channelId: true,
        aggregatorPlatform: true,
        totalAmount: true,
      },
    });

    const grouped = new Map<
      string,
      {
        orderType: string;
        aggregatorPlatform: string | null;
        orderCount: number;
        netSales: Prisma.Decimal;
      }
    >();

    for (const order of orders) {
      const key = `${order.orderType}:${order.aggregatorPlatform ?? 'DIRECT'}`;
      const existing = grouped.get(key) ?? {
        orderType: order.orderType,
        aggregatorPlatform: order.aggregatorPlatform,
        orderCount: 0,
        netSales: ZERO,
      };
      existing.orderCount += 1;
      existing.netSales = existing.netSales.plus(order.totalAmount);
      grouped.set(key, existing);
    }

    return {
      outletId,
      from,
      to,
      channels: Array.from(grouped.values()).map((c) => ({
        orderType: c.orderType,
        aggregatorPlatform: c.aggregatorPlatform,
        orderCount: c.orderCount,
        netSales: formatDecimalMoney(c.netSales),
      })),
    };
  }
}
