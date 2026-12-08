import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PaymentStatus, Prisma, RefundStatus } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { ApproveRefundDto } from '../dto/approve-refund.dto.js';
import { type RefundResponseDto, toRefundResponse } from '../dto/payment-response.dto.js';
import type { ListRefundsQueryDto, RefundRequestDto } from '../dto/refund-request.dto.js';
import type { PaginatedRefundsResult } from '../interfaces/payment.interface.js';
import {
  MONEY_ZERO,
  buildDateRangeFilter,
  buildPaginationMeta,
  resolvePagination,
  toPositiveMoneyDecimal,
} from '../utils/payment-query.util.js';

@Injectable()
export class RefundsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async requestRefund(
    paymentId: string,
    dto: RefundRequestDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RefundResponseDto> {
    const requestedAmount = toPositiveMoneyDecimal(dto.amount, 'amount');

    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        outlet: { select: { id: true, businessId: true } },
      },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, payment.outletId);

    if (
      payment.status !== PaymentStatus.COMPLETED &&
      payment.status !== PaymentStatus.PARTIALLY_REFUNDED
    ) {
      throw new ConflictException(`Cannot refund payment in status '${payment.status}'`);
    }

    const activeRefunds = await this.prisma.refund.findMany({
      where: {
        paymentId,
        status: {
          in: [RefundStatus.PENDING, RefundStatus.APPROVED, RefundStatus.COMPLETED],
        },
      },
      select: { amount: true },
    });

    const reservedOrRefunded = activeRefunds.reduce(
      (acc, r) => acc.plus(new Prisma.Decimal(r.amount)),
      MONEY_ZERO,
    );
    const paymentAmount = new Prisma.Decimal(payment.amount);
    const remainingRefundable = Prisma.Decimal.max(
      MONEY_ZERO,
      paymentAmount.minus(reservedOrRefunded),
    );

    if (requestedAmount.gt(remainingRefundable)) {
      throw new BadRequestException(
        `Refund amount (${formatDecimalMoney(requestedAmount)}) exceeds remaining refundable amount (${formatDecimalMoney(remainingRefundable)})`,
      );
    }

    const created = await this.prisma.refund.create({
      data: {
        outletId: payment.outletId,
        orderId: payment.orderId,
        paymentId: payment.id,
        invoiceId: payment.invoiceId,
        amount: requestedAmount,
        reason: dto.reason,
        status: RefundStatus.PENDING,
        requestedById: actor.id,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: payment.outlet.businessId,
      outletId: payment.outletId,
      action: 'refund.requested',
      targetType: 'REFUND',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        paymentId: payment.id,
        orderId: payment.orderId,
        amount: formatDecimalMoney(created.amount),
        reason: created.reason,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toRefundResponse(created);
  }

  async listOutletRefunds(
    outletId: string,
    query: ListRefundsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedRefundsResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const { page, limit, skip } = resolvePagination(query);
    const requestedAtFilter = buildDateRangeFilter(query);

    const where: Prisma.RefundWhereInput = {
      outletId,
      ...(query.status ? { status: query.status } : {}),
      ...(requestedAtFilter ? { requestedAt: requestedAtFilter } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.refund.findMany({
        where,
        orderBy: [{ requestedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.refund.count({ where }),
    ]);

    return {
      items: items.map(toRefundResponse),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async approveRefund(
    refundId: string,
    dto: ApproveRefundDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RefundResponseDto> {
    const existing = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        outlet: { select: { businessId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Refund request not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== RefundStatus.PENDING) {
      throw new ConflictException(`Cannot approve refund from status '${existing.status}'`);
    }

    const now = new Date();

    const approved = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: existing.paymentId },
        select: { id: true, amount: true, refundedAmount: true },
      });

      const refundAmount = new Prisma.Decimal(existing.amount);
      const nextRefundedAmount = new Prisma.Decimal(payment.refundedAmount)
        .plus(refundAmount)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const paymentTotal = new Prisma.Decimal(payment.amount);

      if (nextRefundedAmount.gt(paymentTotal)) {
        throw new BadRequestException('Refund exceeds original payment amount');
      }

      const nextPaymentStatus = nextRefundedAmount.gte(paymentTotal)
        ? PaymentStatus.REFUNDED
        : PaymentStatus.PARTIALLY_REFUNDED;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: nextRefundedAmount,
          status: nextPaymentStatus,
        },
      });

      const order = await tx.order.findUniqueOrThrow({
        where: { id: existing.orderId },
        select: { id: true, totalAmount: true, paidAmount: true },
      });

      const nextPaid = Prisma.Decimal.max(
        MONEY_ZERO,
        new Prisma.Decimal(order.paidAmount).minus(refundAmount),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const nextDue = Prisma.Decimal.max(
        MONEY_ZERO,
        new Prisma.Decimal(order.totalAmount).minus(nextPaid),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      await tx.order.update({
        where: { id: order.id },
        data: {
          paidAmount: nextPaid,
          balanceDue: nextDue,
        },
      });

      return tx.refund.update({
        where: { id: refundId },
        data: {
          status: RefundStatus.APPROVED,
          approvedById: actor.id,
          approvedAt: now,
          ...(dto.approvalNotes !== undefined ? { approvalNotes: dto.approvalNotes } : {}),
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'refund.approved',
      targetType: 'REFUND',
      targetId: approved.id,
      status: 'SUCCESS',
      metadata: {
        paymentId: approved.paymentId,
        orderId: approved.orderId,
        amount: formatDecimalMoney(approved.amount),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toRefundResponse(approved);
  }

  async rejectRefund(
    refundId: string,
    dto: ApproveRefundDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RefundResponseDto> {
    const existing = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        outlet: { select: { businessId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Refund request not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== RefundStatus.PENDING) {
      throw new ConflictException(`Cannot reject refund from status '${existing.status}'`);
    }

    const rejected = await this.prisma.refund.update({
      where: { id: refundId },
      data: {
        status: RefundStatus.REJECTED,
        rejectedById: actor.id,
        rejectedAt: new Date(),
        ...(dto.approvalNotes !== undefined ? { approvalNotes: dto.approvalNotes } : {}),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'refund.rejected',
      targetType: 'REFUND',
      targetId: rejected.id,
      status: 'SUCCESS',
      metadata: {
        paymentId: rejected.paymentId,
        amount: formatDecimalMoney(rejected.amount),
        approvalNotes: rejected.approvalNotes,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toRefundResponse(rejected);
  }

  async completeRefund(
    refundId: string,
    dto: ApproveRefundDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RefundResponseDto> {
    const existing = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        outlet: { select: { businessId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Refund request not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status !== RefundStatus.APPROVED) {
      throw new ConflictException(
        `Only APPROVED refunds can be marked completed (current status: ${existing.status})`,
      );
    }

    const completed = await this.prisma.refund.update({
      where: { id: refundId },
      data: {
        status: RefundStatus.COMPLETED,
        completedAt: new Date(),
        ...(dto.approvalNotes !== undefined ? { approvalNotes: dto.approvalNotes } : {}),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'refund.completed',
      targetType: 'REFUND',
      targetId: completed.id,
      status: 'SUCCESS',
      metadata: {
        paymentId: completed.paymentId,
        amount: formatDecimalMoney(completed.amount),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toRefundResponse(completed);
  }
}
