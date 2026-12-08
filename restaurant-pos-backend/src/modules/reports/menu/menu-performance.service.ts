import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { OrderItemStatus, OrderStatus, Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100');

@Injectable()
export class MenuPerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) { }

  async getTopItems(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    limitRaw: number | undefined,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);
    const limit = Math.min(limitRaw ?? 10, 100);

    const sales = await this.aggregateItemSales(outletId, from, to);
    const sorted = [...sales]
      .sort((a, b) => b.quantity - a.quantity || b.revenue.comparedTo(a.revenue))
      .slice(0, limit);

    return {
      outletId,
      from,
      to,
      items: sorted.map((s) => ({
        menuItemId: s.menuItemId,
        name: s.name,
        quantitySold: s.quantity,
        revenue: formatDecimalMoney(s.revenue),
      })),
    };
  }

  async getSlowItems(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { businessId: true },
    });

    const [sales, catalogItems] = await Promise.all([
      this.aggregateItemSales(outletId, from, to),
      outlet
        ? this.prisma.menuItem.findMany({
          where: { businessId: outlet.businessId, status: 'ACTIVE' },
          select: { id: true, name: true },
        })
        : Promise.resolve([]),
    ]);

    const salesByItemId = new Map(sales.map((s) => [s.menuItemId, s]));
    const combined = catalogItems.map((item) => {
      const hit = salesByItemId.get(item.id);
      return {
        menuItemId: item.id,
        name: item.name,
        quantitySold: hit?.quantity ?? 0,
        revenue: hit?.revenue ?? ZERO,
      };
    });

    combined.sort((a, b) => a.quantitySold - b.quantitySold || a.revenue.comparedTo(b.revenue));

    return {
      outletId,
      from,
      to,
      items: combined.slice(0, 20).map((s) => ({
        menuItemId: s.menuItemId,
        name: s.name,
        quantitySold: s.quantitySold,
        revenue: formatDecimalMoney(s.revenue),
      })),
    };
  }

  async getFoodCost(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const sales = await this.aggregateItemSales(outletId, from, to);
    const menuItemIds = sales.map((s) => s.menuItemId);

    const recipes =
      menuItemIds.length > 0
        ? await this.prisma.recipeIngredient.findMany({
          where: { menuItemId: { in: menuItemIds } },
          include: { ingredient: { select: { standardCost: true } } },
        })
        : [];

    const unitCostByMenuItem = new Map<string, Prisma.Decimal>();
    for (const ri of recipes) {
      const effectiveQty = ri.quantity
        .mul(ri.yieldPercent.div(HUNDRED))
        .mul(new Prisma.Decimal('1').add(ri.wastagePercent.div(HUNDRED)));
      const lineCost = effectiveQty.mul(ri.ingredient?.standardCost ?? ZERO);
      const prev = unitCostByMenuItem.get(ri.menuItemId) ?? ZERO;
      unitCostByMenuItem.set(ri.menuItemId, prev.plus(lineCost));
    }

    let totalRevenue = ZERO;
    let totalFoodCost = ZERO;

    const items = sales.map((s) => {
      const unitRecipeCost = unitCostByMenuItem.get(s.menuItemId) ?? ZERO;
      const itemFoodCost = unitRecipeCost
        .mul(s.quantity)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const itemFoodCostPercent = s.revenue.gt(ZERO)
        ? itemFoodCost.div(s.revenue).mul(HUNDRED).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        : ZERO;

      totalRevenue = totalRevenue.plus(s.revenue);
      totalFoodCost = totalFoodCost.plus(itemFoodCost);

      return {
        menuItemId: s.menuItemId,
        name: s.name,
        quantitySold: s.quantity,
        revenue: formatDecimalMoney(s.revenue),
        theoreticalFoodCost: formatDecimalMoney(itemFoodCost),
        foodCostPercent: formatDecimalMoney(itemFoodCostPercent),
      };
    });

    const overallFoodCostPercent = totalRevenue.gt(ZERO)
      ? totalFoodCost
        .div(totalRevenue)
        .mul(HUNDRED)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      : ZERO;

    return {
      outletId,
      from,
      to,
      totalRevenue: formatDecimalMoney(totalRevenue),
      totalFoodCost: formatDecimalMoney(totalFoodCost),
      overallFoodCostPercent: formatDecimalMoney(overallFoodCostPercent),
      items,
    };
  }

  private async aggregateItemSales(outletId: string, from: Date, to: Date) {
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

    const map = new Map<
      string,
      { menuItemId: string; name: string; quantity: number; revenue: Prisma.Decimal }
    >();

    for (const order of orders) {
      for (const item of order.items) {
        const existing = map.get(item.menuItemId) ?? {
          menuItemId: item.menuItemId,
          name: item.name,
          quantity: 0,
          revenue: ZERO,
        };
        existing.quantity += item.quantity;
        existing.revenue = existing.revenue.plus(item.lineTotal);
        map.set(item.menuItemId, existing);
      }
    }

    return Array.from(map.values());
  }
}


