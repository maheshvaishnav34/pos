import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

@Injectable()
export class InventoryReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getStockStatus(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const balances = await this.prisma.stockBalance.findMany({
      where: { outletId },
      include: {
        ingredient: {
          select: { id: true, name: true, code: true, unit: true, reorderLevel: true },
        },
      },
      orderBy: { ingredient: { name: 'asc' } },
    });

    let totalValuation = ZERO;
    const items = balances.map((b) => {
      const value = b.currentQty.mul(b.avgCost).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      totalValuation = totalValuation.plus(value);
      return {
        ingredientId: b.ingredientId,
        name: b.ingredient.name,
        code: b.ingredient.code,
        unit: b.ingredient.unit,
        currentQty: b.currentQty.toFixed(4),
        reorderLevel: b.ingredient.reorderLevel.toFixed(4),
        avgCost: formatDecimalMoney(b.avgCost),
        stockValue: formatDecimalMoney(value),
        isLowStock: b.currentQty.lte(b.ingredient.reorderLevel),
      };
    });

    return {
      outletId,
      totalIngredients: items.length,
      lowStockCount: items.filter((i) => i.isLowStock).length,
      totalValuation: formatDecimalMoney(totalValuation),
      items,
    };
  }

  async getMovement(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    ingredientId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const where: Prisma.StockLedgerWhereInput = {
      outletId,
      performedAt: { gte: from, lte: to },
      ...(ingredientId ? { ingredientId } : {}),
    };

    const entries = await this.prisma.stockLedger.findMany({
      where,
      include: {
        ingredient: { select: { id: true, name: true, code: true, unit: true } },
      },
      orderBy: { performedAt: 'desc' },
    });

    return {
      outletId,
      from,
      to,
      count: entries.length,
      items: entries.map((e) => ({
        id: e.id,
        ingredientId: e.ingredientId,
        ingredientName: e.ingredient.name,
        movementType: e.movementType,
        qty: e.qty.toFixed(4),
        unitCost: formatDecimalMoney(e.unitCost),
        totalCost: formatDecimalMoney(e.totalCost),
        referenceType: e.referenceType,
        referenceId: e.referenceId,
        performedAt: e.performedAt,
      })),
    };
  }

  async getLowStock(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const [balances, openAlerts] = await Promise.all([
      this.prisma.stockBalance.findMany({
        where: { outletId },
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              code: true,
              unit: true,
              reorderLevel: true,
              reorderQty: true,
            },
          },
        },
      }),
      this.prisma.stockAlert.findMany({
        where: { outletId, isAcknowledged: false },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const lowStockItems = balances
      .filter((b) => b.currentQty.lte(b.ingredient.reorderLevel))
      .map((b) => ({
        ingredientId: b.ingredientId,
        name: b.ingredient.name,
        code: b.ingredient.code,
        unit: b.ingredient.unit,
        currentQty: b.currentQty.toFixed(4),
        reorderLevel: b.ingredient.reorderLevel.toFixed(4),
        recommendedReorderQty: b.ingredient.reorderQty.toFixed(4),
      }));

    return {
      outletId,
      lowStockItems,
      unacknowledgedAlertsCount: openAlerts.length,
      openAlerts,
    };
  }

  async getPurchaseRegister(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const purchaseOrders = await this.prisma.purchaseOrder.findMany({
      where: {
        outletId,
        createdAt: { gte: from, lte: to },
      },
      include: {
        supplier: { select: { id: true, name: true, code: true } },
        goodsReceipts: { select: { id: true, grnNumber: true, status: true, receivedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalPurchaseValue = ZERO;
    for (const po of purchaseOrders) {
      totalPurchaseValue = totalPurchaseValue.plus(po.totalAmount);
    }

    return {
      outletId,
      from,
      to,
      totalPurchaseOrders: purchaseOrders.length,
      totalPurchaseValue: formatDecimalMoney(totalPurchaseValue),
      items: purchaseOrders.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        status: po.status,
        supplier: po.supplier,
        totalAmount: formatDecimalMoney(po.totalAmount),
        createdAt: po.createdAt,
        goodsReceipts: po.goodsReceipts,
      })),
    };
  }
}
