import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PaymentStatus, Prisma, ShiftStatus } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

const ZERO = new Prisma.Decimal('0.00');

@Injectable()
export class PaymentReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getSummary(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const payments = await this.prisma.payment.findMany({
      where: {
        outletId,
        processedAt: { gte: from, lte: to },
      },
      select: {
        status: true,
        amount: true,
        refundedAmount: true,
      },
    });

    let totalCollected = ZERO;
    let totalRefunded = ZERO;
    let voidedAmount = ZERO;
    let completedCount = 0;

    for (const p of payments) {
      if (p.status === PaymentStatus.VOIDED) {
        voidedAmount = voidedAmount.plus(p.amount);
        continue;
      }
      if (p.status === PaymentStatus.FAILED) {
        continue;
      }
      completedCount += 1;
      totalCollected = totalCollected.plus(p.amount);
      totalRefunded = totalRefunded.plus(p.refundedAmount);
    }

    const netCollected = totalCollected.minus(totalRefunded);

    return {
      outletId,
      from,
      to,
      totalTransactions: payments.length,
      completedTransactions: completedCount,
      totalCollected: formatDecimalMoney(totalCollected),
      totalRefunded: formatDecimalMoney(totalRefunded),
      voidedAmount: formatDecimalMoney(voidedAmount),
      netCollected: formatDecimalMoney(netCollected),
    };
  }

  async getByMethod(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const payments = await this.prisma.payment.findMany({
      where: {
        outletId,
        processedAt: { gte: from, lte: to },
        status: { notIn: [PaymentStatus.VOIDED, PaymentStatus.FAILED] },
      },
      select: {
        paymentMethod: true,
        amount: true,
        refundedAmount: true,
      },
    });

    const grouped = new Map<
      string,
      { count: number; grossAmount: Prisma.Decimal; refundedAmount: Prisma.Decimal }
    >();

    for (const p of payments) {
      const existing = grouped.get(p.paymentMethod) ?? {
        count: 0,
        grossAmount: ZERO,
        refundedAmount: ZERO,
      };
      existing.count += 1;
      existing.grossAmount = existing.grossAmount.plus(p.amount);
      existing.refundedAmount = existing.refundedAmount.plus(p.refundedAmount);
      grouped.set(p.paymentMethod, existing);
    }

    return {
      outletId,
      from,
      to,
      methods: Array.from(grouped.entries()).map(([method, data]) => ({
        paymentMethod: method,
        transactionCount: data.count,
        grossAmount: formatDecimalMoney(data.grossAmount),
        refundedAmount: formatDecimalMoney(data.refundedAmount),
        netAmount: formatDecimalMoney(data.grossAmount.minus(data.refundedAmount)),
      })),
    };
  }

  async getCashVariance(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const shifts = await this.prisma.cashierShift.findMany({
      where: {
        outletId,
        status: ShiftStatus.CLOSED,
        closedAt: { gte: from, lte: to },
      },
      include: {
        cashier: { select: { id: true, name: true } },
      },
      orderBy: { closedAt: 'desc' },
    });

    let totalVariance = ZERO;
    const rows = shifts.map((shift) => {
      const variance = shift.variance ?? ZERO;
      totalVariance = totalVariance.plus(variance);
      return {
        shiftId: shift.id,
        cashierId: shift.cashierId,
        cashierName: shift.cashier?.name ?? null,
        openedAt: shift.openedAt,
        closedAt: shift.closedAt,
        openingBalance: formatDecimalMoney(shift.openingBalance),
        expectedBalance: shift.expectedBalance ? formatDecimalMoney(shift.expectedBalance) : null,
        closingBalance: shift.closingBalance ? formatDecimalMoney(shift.closingBalance) : null,
        variance: formatDecimalMoney(variance),
        varianceReason: shift.varianceReason,
      };
    });

    return {
      outletId,
      from,
      to,
      closedShiftsCount: rows.length,
      totalVariance: formatDecimalMoney(totalVariance),
      shifts: rows,
    };
  }
}
