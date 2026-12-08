import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { OrderStatus, Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import { parseMandatoryDateRange } from '../utils/report-date.util.js';

@Injectable()
export class StaffAuditReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getShiftSummary(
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
        openedAt: { gte: from, lte: to },
      },
      include: {
        cashier: { select: { id: true, name: true } },
      },
      orderBy: { openedAt: 'desc' },
    });

    return {
      outletId,
      from,
      to,
      totalShifts: shifts.length,
      shifts: shifts.map((s) => ({
        id: s.id,
        cashierId: s.cashierId,
        cashierName: s.cashier?.name ?? null,
        status: s.status,
        openingBalance: formatDecimalMoney(s.openingBalance),
        expectedBalance: s.expectedBalance ? formatDecimalMoney(s.expectedBalance) : null,
        closingBalance: s.closingBalance ? formatDecimalMoney(s.closingBalance) : null,
        variance: s.variance ? formatDecimalMoney(s.variance) : null,
        openedAt: s.openedAt,
        closedAt: s.closedAt,
      })),
    };
  }

  async getDiscountLog(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const discounts = await this.prisma.orderDiscount.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        order: { outletId },
      },
      include: {
        order: { select: { id: true, orderNumber: true, totalAmount: true } },
        approvedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      outletId,
      from,
      to,
      count: discounts.length,
      items: discounts.map((d) => ({
        id: d.id,
        orderId: d.orderId,
        orderNumber: d.order?.orderNumber ?? null,
        discountType: d.discountType,
        label: d.label,
        code: d.code,
        discountAmount: formatDecimalMoney(d.discountAmount),
        approvedBy: d.approvedBy ?? null,
        approvalReason: d.approvalReason,
        createdAt: d.createdAt,
      })),
    };
  }

  async getVoidLog(outletId: string, fromRaw: string, toRaw: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const voidedOrders = await this.prisma.order.findMany({
      where: {
        outletId,
        status: OrderStatus.VOIDED,
        voidedAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        orderNumber: true,
        totalAmount: true,
        voidReason: true,
        voidedById: true,
        voidedAt: true,
      },
      orderBy: { voidedAt: 'desc' },
    });

    return {
      outletId,
      from,
      to,
      count: voidedOrders.length,
      items: voidedOrders.map((o) => ({
        ...o,
        totalAmount: formatDecimalMoney(o.totalAmount),
      })),
    };
  }

  async getAuditLog(
    outletId: string,
    fromRaw: string,
    toRaw: string,
    userId: string | undefined,
    action: string | undefined,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const { from, to } = parseMandatoryDateRange(fromRaw, toRaw);

    const where: Prisma.AuditLogWhereInput = {
      outletId,
      createdAt: { gte: from, lte: to },
      ...(userId ? { actorUserId: userId } : {}),
      ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
    };

    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return {
      outletId,
      from,
      to,
      count: logs.length,
      items: logs,
    };
  }
}
