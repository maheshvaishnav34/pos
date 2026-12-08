import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { OrderStatus, Prisma, RefundStatus } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

@Injectable()
export class FinanceReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getSummary(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const [orders, refunds] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          outletId,
          status: OrderStatus.COMPLETED,
          createdAt: { gte: from, lte: to },
        },
        select: {
          subtotal: true,
          discountAmount: true,
          taxAmount: true,
          serviceCharge: true,
          roundingAmount: true,
          totalAmount: true,
          taxLines: {
            select: {
              taxLabel: true,
              taxableAmount: true,
              taxAmount: true,
            },
          },
        },
      }),
      this.prisma.refund.findMany({
        where: {
          outletId,
          status: RefundStatus.COMPLETED,
          completedAt: { gte: from, lte: to },
        },
        select: { amount: true },
      }),
    ]);

    let grossSales = ZERO;
    let totalDiscounts = ZERO;
    let totalTax = ZERO;
    let totalServiceCharge = ZERO;
    let totalRounding = ZERO;
    let totalBilled = ZERO;
    const taxByLabel = new Map<
      string,
      { taxableAmount: Prisma.Decimal; taxAmount: Prisma.Decimal }
    >();

    for (const o of orders) {
      grossSales = grossSales.plus(o.subtotal);
      totalDiscounts = totalDiscounts.plus(o.discountAmount);
      totalTax = totalTax.plus(o.taxAmount);
      totalServiceCharge = totalServiceCharge.plus(o.serviceCharge);
      totalRounding = totalRounding.plus(o.roundingAmount);
      totalBilled = totalBilled.plus(o.totalAmount);

      for (const tl of o.taxLines) {
        const entry = taxByLabel.get(tl.taxLabel) ?? { taxableAmount: ZERO, taxAmount: ZERO };
        entry.taxableAmount = entry.taxableAmount.plus(tl.taxableAmount);
        entry.taxAmount = entry.taxAmount.plus(tl.taxAmount);
        taxByLabel.set(tl.taxLabel, entry);
      }
    }

    let totalRefunds = ZERO;
    for (const r of refunds) {
      totalRefunds = totalRefunds.plus(r.amount);
    }

    const netRevenue = totalBilled.minus(totalRefunds);

    return {
      outletId,
      from,
      to,
      completedOrdersCount: orders.length,
      grossSales: formatDecimalMoney(grossSales),
      totalDiscounts: formatDecimalMoney(totalDiscounts),
      totalTax: formatDecimalMoney(totalTax),
      totalServiceCharge: formatDecimalMoney(totalServiceCharge),
      totalRounding: formatDecimalMoney(totalRounding),
      totalBilled: formatDecimalMoney(totalBilled),
      totalRefunds: formatDecimalMoney(totalRefunds),
      netRevenue: formatDecimalMoney(netRevenue),
      taxBreakdown: Array.from(taxByLabel.entries()).map(([taxLabel, data]) => ({
        taxLabel,
        taxableAmount: formatDecimalMoney(data.taxableAmount),
        taxAmount: formatDecimalMoney(data.taxAmount),
      })),
    };
  }
}
