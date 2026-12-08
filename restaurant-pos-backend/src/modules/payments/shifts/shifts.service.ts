import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  type CashierShift,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ShiftStatus,
  UserStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { CloseShiftDto, ListShiftsQueryDto } from '../dto/close-shift.dto.js';
import type { OpenShiftDto } from '../dto/open-shift.dto.js';
import {
  type CashierShiftResponseDto,
  toCashierShiftResponse,
} from '../dto/payment-response.dto.js';
import type { PaginatedShiftsResult } from '../interfaces/payment.interface.js';
import type { ShiftPaymentMethodTotal } from '../interfaces/receipt.interface.js';
import {
  MONEY_ZERO,
  buildDateRangeFilter,
  buildPaginationMeta,
  resolvePagination,
  toNonNegativeMoneyDecimal,
} from '../utils/payment-query.util.js';

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  private async ensureOutletContext(outletId: string): Promise<{ id: string; businessId: string }> {
    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }
    return outlet;
  }

  private async computeShiftCashMetrics(
    shift: CashierShift,
    cutoffTime: Date,
  ): Promise<{
    totalCashCollected: Prisma.Decimal;
    totalCashRefunded: Prisma.Decimal;
    expectedBalance: Prisma.Decimal;
    byMethod: ShiftPaymentMethodTotal[];
  }> {
    const payments = await this.prisma.payment.findMany({
      where: {
        outletId: shift.outletId,
        status: {
          notIn: [PaymentStatus.PENDING, PaymentStatus.FAILED, PaymentStatus.VOIDED],
        },
        OR: [
          { shiftId: shift.id },
          {
            shiftId: null,
            processedById: shift.cashierId,
            processedAt: { gte: shift.openedAt, lte: cutoffTime },
          },
        ],
      },
      select: {
        id: true,
        paymentMethod: true,
        amount: true,
      },
    });

    const methodMap = new Map<PaymentMethod, { amount: Prisma.Decimal; count: number }>();
    let totalCashCollected = MONEY_ZERO;
    const cashPaymentIds: string[] = [];

    for (const payment of payments) {
      const amt = new Prisma.Decimal(payment.amount);
      const entry = methodMap.get(payment.paymentMethod) ?? { amount: MONEY_ZERO, count: 0 };
      entry.amount = entry.amount.plus(amt);
      entry.count += 1;
      methodMap.set(payment.paymentMethod, entry);

      if (payment.paymentMethod === PaymentMethod.CASH) {
        totalCashCollected = totalCashCollected.plus(amt);
        cashPaymentIds.push(payment.id);
      }
    }

    const refunds =
      cashPaymentIds.length > 0
        ? await this.prisma.refund.findMany({
            where: {
              outletId: shift.outletId,
              paymentId: { in: cashPaymentIds },
              status: { in: [RefundStatus.APPROVED, RefundStatus.COMPLETED] },
            },
            select: { amount: true },
          })
        : [];

    const totalCashRefunded = refunds.reduce(
      (acc, r) => acc.plus(new Prisma.Decimal(r.amount)),
      MONEY_ZERO,
    );

    const expectedBalance = new Prisma.Decimal(shift.openingBalance)
      .plus(totalCashCollected)
      .minus(totalCashRefunded)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const byMethod: ShiftPaymentMethodTotal[] = Array.from(methodMap.entries()).map(
      ([paymentMethod, stats]) => ({
        paymentMethod,
        totalAmount: formatDecimalMoney(stats.amount),
        transactionCount: stats.count,
      }),
    );

    return {
      totalCashCollected: totalCashCollected.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
      totalCashRefunded: totalCashRefunded.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
      expectedBalance,
      byMethod,
    };
  }

  async openShift(
    outletId: string,
    dto: OpenShiftDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CashierShiftResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletContext(outletId);

    const existingOpen = await this.prisma.cashierShift.findFirst({
      where: { outletId, cashierId: actor.id, status: ShiftStatus.OPEN },
      select: { id: true },
    });
    if (existingOpen) {
      throw new ConflictException(
        'Cashier already has an open shift in this outlet. Close it before opening a new one.',
      );
    }

    const openingBalance = toNonNegativeMoneyDecimal(dto.openingBalance, 'openingBalance');

    const created = await this.prisma.cashierShift.create({
      data: {
        outletId,
        cashierId: actor.id,
        status: ShiftStatus.OPEN,
        openingBalance,
        denominations: dto.denominations as Prisma.InputJsonValue | undefined,
        openedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'shift.opened',
      targetType: 'CASHIER_SHIFT',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        openingBalance: formatDecimalMoney(created.openingBalance),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toCashierShiftResponse(created, []);
  }

  async getCurrentShift(
    outletId: string,
    actor: AuthenticatedUser,
  ): Promise<CashierShiftResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletContext(outletId);

    const openShift = await this.prisma.cashierShift.findFirst({
      where: { outletId, cashierId: actor.id, status: ShiftStatus.OPEN },
      orderBy: [{ openedAt: 'desc' }],
    });
    if (!openShift) {
      throw new NotFoundException('No open shift found for the current user in this outlet');
    }

    const metrics = await this.computeShiftCashMetrics(openShift, new Date());

    return {
      ...toCashierShiftResponse(openShift, metrics.byMethod),
      expectedBalance: formatDecimalMoney(metrics.expectedBalance),
    };
  }

  async closeShift(
    outletId: string,
    dto: CloseShiftDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CashierShiftResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletContext(outletId);

    const openShift = dto.shiftId
      ? await this.prisma.cashierShift.findFirst({
          where: { id: dto.shiftId, outletId, status: ShiftStatus.OPEN },
        })
      : await this.prisma.cashierShift.findFirst({
          where: { outletId, cashierId: actor.id, status: ShiftStatus.OPEN },
        });

    if (!openShift) {
      throw new NotFoundException('No open shift found to close');
    }

    if (dto.managerApprovedById) {
      const approver = await this.prisma.user.findUnique({
        where: { id: dto.managerApprovedById },
        select: {
          id: true,
          status: true,
          outletAccesses: { where: { outletId, isActive: true }, select: { id: true } },
          businessUsers: {
            where: { businessId: outlet.businessId, isActive: true },
            select: { id: true },
          },
        },
      });
      if (!approver || approver.status !== UserStatus.ACTIVE) {
        throw new BadRequestException('managerApprovedById must reference an ACTIVE user');
      }
      if (approver.outletAccesses.length === 0 && approver.businessUsers.length === 0) {
        throw new BadRequestException('Approving manager must belong to this outlet or business');
      }
    }

    const closedAt = new Date();
    const metrics = await this.computeShiftCashMetrics(openShift, closedAt);

    const closingBalance = toNonNegativeMoneyDecimal(dto.closingBalance, 'closingBalance');
    const variance = closingBalance
      .minus(metrics.expectedBalance)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const closed = await this.prisma.cashierShift.update({
      where: { id: openShift.id },
      data: {
        status: ShiftStatus.CLOSED,
        closingBalance,
        expectedBalance: metrics.expectedBalance,
        variance,
        varianceReason: dto.varianceReason ?? null,
        denominations: (dto.denominations ?? openShift.denominations) as
          Prisma.InputJsonValue | undefined,
        managerApprovedById: dto.managerApprovedById ?? null,
        closedAt,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'shift.closed',
      targetType: 'CASHIER_SHIFT',
      targetId: closed.id,
      status: 'SUCCESS',
      metadata: {
        openingBalance: formatDecimalMoney(closed.openingBalance),
        expectedBalance: formatDecimalMoney(metrics.expectedBalance),
        closingBalance: formatDecimalMoney(closingBalance),
        variance: formatDecimalMoney(variance),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toCashierShiftResponse(closed, metrics.byMethod);
  }

  async listShifts(
    outletId: string,
    query: ListShiftsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedShiftsResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletContext(outletId);

    const { page, limit, skip } = resolvePagination(query);
    const openedAtFilter = buildDateRangeFilter(query);

    const where: Prisma.CashierShiftWhereInput = {
      outletId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.cashierId ? { cashierId: query.cashierId } : {}),
      ...(openedAtFilter ? { openedAt: openedAtFilter } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.cashierShift.findMany({
        where,
        orderBy: [{ openedAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.cashierShift.count({ where }),
    ]);

    return {
      items: items.map((shift) => toCashierShiftResponse(shift)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getShiftById(
    outletId: string,
    shiftId: string,
    actor: AuthenticatedUser,
  ): Promise<CashierShiftResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletContext(outletId);

    const shift = await this.prisma.cashierShift.findFirst({
      where: { id: shiftId, outletId },
    });
    if (!shift) {
      throw new NotFoundException('Cashier shift not found in this outlet');
    }

    const metrics = await this.computeShiftCashMetrics(shift, shift.closedAt ?? new Date());
    const response = toCashierShiftResponse(shift, metrics.byMethod);
    if (shift.status === ShiftStatus.OPEN) {
      response.expectedBalance = formatDecimalMoney(metrics.expectedBalance);
    }
    return response;
  }
}
