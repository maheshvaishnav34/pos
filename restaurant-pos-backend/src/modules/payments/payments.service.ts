import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  LoyaltyTxType,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ShiftStatus,
  TableStatus,
} from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { LoyaltyService } from '../customers/loyalty/loyalty.service.js';
import { TierEvaluationService } from '../customers/loyalty/tier-evaluation.service.js';
import { formatDecimalMoney } from '../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type {
  CollectPaymentDto,
  ListPaymentsQueryDto,
  VoidPaymentDto,
} from './dto/collect-payment.dto.js';
import {
  type CollectPaymentResultDto,
  type PaymentResponseDto,
  toPaymentResponse,
} from './dto/payment-response.dto.js';
import type { PaginatedPaymentsResult, PaymentSummary } from './interfaces/payment.interface.js';
import {
  MONEY_ZERO,
  buildDateRangeFilter,
  buildPaginationMeta,
  resolvePagination,
  toPositiveMoneyDecimal,
} from './utils/payment-query.util.js';

interface NormalizedTenderInput {
  paymentMethod: PaymentMethod;
  amount: Prisma.Decimal;
  referenceNumber: string | null;
  gatewayTransactionId: string | null;
  gatewayResponse: Prisma.InputJsonValue | undefined;
  notes: string | null;
}

const ACTIVE_ORDER_STATUSES_FOR_TABLE: OrderStatus[] = [
  OrderStatus.DRAFT,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.SERVED,
];

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() private readonly loyaltyService?: LoyaltyService,
    @Optional() private readonly tierEvaluation?: TierEvaluationService,
  ) {}

  private normalizeTenders(dto: CollectPaymentDto): NormalizedTenderInput[] {
    const hasArray = Array.isArray(dto.payments) && dto.payments.length > 0;
    const hasTopLevel = dto.paymentMethod !== undefined || dto.amount !== undefined;

    if (hasArray && hasTopLevel) {
      throw new BadRequestException(
        'Provide either top-level paymentMethod/amount OR a payments array, not both',
      );
    }

    if (hasArray && dto.payments) {
      return dto.payments.map((item, idx) => ({
        paymentMethod: item.paymentMethod,
        amount: toPositiveMoneyDecimal(item.amount, `payments[${idx}].amount`),
        referenceNumber: item.referenceNumber ?? null,
        gatewayTransactionId: item.gatewayTransactionId ?? null,
        gatewayResponse: item.gatewayResponse as Prisma.InputJsonValue | undefined,
        notes: item.notes ?? null,
      }));
    }

    if (dto.paymentMethod !== undefined && dto.amount !== undefined) {
      return [
        {
          paymentMethod: dto.paymentMethod,
          amount: toPositiveMoneyDecimal(dto.amount, 'amount'),
          referenceNumber: dto.referenceNumber ?? null,
          gatewayTransactionId: dto.gatewayTransactionId ?? null,
          gatewayResponse: dto.gatewayResponse as Prisma.InputJsonValue | undefined,
          notes: dto.notes ?? null,
        },
      ];
    }

    throw new BadRequestException('Payment method and amount are required');
  }

  async collectPayment(
    orderId: string,
    dto: CollectPaymentDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<CollectPaymentResultDto> {
    const tenders = this.normalizeTenders(dto);

    const initialOrder = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        outletId: true,
        businessId: true,
        orderNumber: true,
      },
    });
    if (!initialOrder) {
      throw new NotFoundException('Order not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, initialOrder.outletId);

    const incomingTotal = tenders
      .reduce((acc, item) => acc.plus(item.amount), MONEY_ZERO)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const now = new Date();

    const txResult = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          outletId: true,
          businessId: true,
          orderNumber: true,
          orderType: true,
          status: true,
          tableId: true,
          customerId: true,
          guestPhone: true,
          cashierId: true,
          totalAmount: true,
          paidAmount: true,
          balanceDue: true,
          completedAt: true,
        },
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.VOIDED) {
        throw new ConflictException(`Cannot collect payment for a ${order.status} order`);
      }

      const orderTotal = new Prisma.Decimal(order.totalAmount);
      if (orderTotal.lte(MONEY_ZERO)) {
        throw new BadRequestException(
          'Order totalAmount must be greater than 0.00 before collecting payment',
        );
      }

      const currentPaid = new Prisma.Decimal(order.paidAmount);
      const currentBalanceDue = Prisma.Decimal.max(MONEY_ZERO, orderTotal.minus(currentPaid));

      if (currentBalanceDue.lte(MONEY_ZERO)) {
        throw new ConflictException('Order is already fully paid');
      }

      if (incomingTotal.gt(currentBalanceDue)) {
        throw new BadRequestException(
          `Payment total (${formatDecimalMoney(incomingTotal)}) exceeds remaining balance due (${formatDecimalMoney(currentBalanceDue)})`,
        );
      }

      let resolvedShiftId: string | null;
      if (dto.shiftId) {
        const explicitShift = await tx.cashierShift.findFirst({
          where: { id: dto.shiftId, outletId: order.outletId, status: ShiftStatus.OPEN },
          select: { id: true },
        });
        if (!explicitShift) {
          throw new ConflictException('Specified cashier shift is not open in this outlet');
        }
        resolvedShiftId = explicitShift.id;
      } else {
        const callerShift = await tx.cashierShift.findFirst({
          where: { outletId: order.outletId, cashierId: actor.id, status: ShiftStatus.OPEN },
          select: { id: true },
        });
        resolvedShiftId = callerShift?.id ?? null;
      }

      const activeInvoice = await tx.invoice.findFirst({
        where: { orderId: order.id, status: { not: 'CANCELLED' } },
        select: { id: true },
      });

      const createdPayments = [];
      for (const tender of tenders) {
        if (tender.paymentMethod === PaymentMethod.LOYALTY_POINTS) {
          const orderWithCustomer = order as typeof order & {
            customerId?: string | null;
            guestPhone?: string | null;
          };
          let customerId = orderWithCustomer.customerId ?? null;
          if (!customerId && orderWithCustomer.guestPhone) {
            const matched = await tx.customer.findFirst({
              where: { businessId: order.businessId, phone: orderWithCustomer.guestPhone },
              select: { id: true },
            });
            customerId = matched?.id ?? null;
          }
          if (!customerId) {
            throw new BadRequestException(
              'Loyalty points payment requires a linked customer on the order',
            );
          }
          const customer = await tx.customer.findUnique({ where: { id: customerId } });
          if (!customer) {
            throw new NotFoundException('Linked customer not found');
          }
          if (customer.loyaltyPoints.lt(tender.amount)) {
            throw new BadRequestException(
              `Insufficient loyalty points for payment (available: ${formatDecimalMoney(customer.loyaltyPoints)})`,
            );
          }
          const nextBalance = customer.loyaltyPoints
            .minus(tender.amount)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
          await tx.customer.update({
            where: { id: customer.id },
            data: { loyaltyPoints: nextBalance },
          });
          await tx.loyaltyTransaction.create({
            data: {
              customerId: customer.id,
              outletId: order.outletId,
              txType: LoyaltyTxType.REDEEM,
              points: tender.amount.neg(),
              orderId: order.id,
              referenceType: 'PAYMENT',
              referenceId: order.id,
              notes: `Redeemed ${formatDecimalMoney(tender.amount)} loyalty points toward order ${order.orderNumber}`,
              createdById: actor.id,
            },
          });
          if (this.tierEvaluation) {
            await this.tierEvaluation.evaluateAndUpdateTier(
              tx,
              customer.businessId,
              customer.id,
              nextBalance,
              customer.loyaltyTier,
            );
          }
        }

        const created = await tx.payment.create({
          data: {
            outletId: order.outletId,
            orderId: order.id,
            invoiceId: activeInvoice?.id ?? null,
            shiftId: resolvedShiftId,
            paymentMethod: tender.paymentMethod,
            status: PaymentStatus.COMPLETED,
            amount: tender.amount,
            refundedAmount: MONEY_ZERO,
            referenceNumber: tender.referenceNumber,
            gatewayTransactionId: tender.gatewayTransactionId,
            gatewayResponse: tender.gatewayResponse,
            notes: tender.notes,
            processedById: actor.id,
            processedAt: now,
          },
        });
        createdPayments.push(created);
      }

      const newPaidAmount = currentPaid
        .plus(incomingTotal)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const newBalanceDue = Prisma.Decimal.max(
        MONEY_ZERO,
        orderTotal.minus(newPaidAmount),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      const becomesCompleted =
        newBalanceDue.equals(MONEY_ZERO) && order.status !== OrderStatus.COMPLETED;

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          paidAmount: newPaidAmount,
          balanceDue: newBalanceDue,
          cashierId: order.cashierId ?? actor.id,
          ...(becomesCompleted ? { status: OrderStatus.COMPLETED, completedAt: now } : {}),
        },
        select: {
          id: true,
          orderNumber: true,
          outletId: true,
          businessId: true,
          status: true,
          totalAmount: true,
          paidAmount: true,
          balanceDue: true,
        },
      });

      let releasedTable: { id: string; tableNumber: string } | null = null;
      if (becomesCompleted && order.orderType === OrderType.DINE_IN && order.tableId) {
        const otherActiveOrders = await tx.order.count({
          where: {
            tableId: order.tableId,
            id: { not: order.id },
            status: { in: ACTIVE_ORDER_STATUSES_FOR_TABLE },
          },
        });
        if (otherActiveOrders === 0) {
          const table = await tx.table.findUnique({
            where: { id: order.tableId },
            select: { id: true, tableNumber: true, status: true },
          });
          if (
            table &&
            (table.status === TableStatus.OCCUPIED || table.status === TableStatus.RESERVED)
          ) {
            await tx.table.update({
              where: { id: table.id },
              data: { status: TableStatus.CLEANING },
            });
            releasedTable = { id: table.id, tableNumber: table.tableNumber };
          }
        }
      }

      return {
        updatedOrder,
        createdPayments,
        becomesCompleted,
        releasedTable,
      };
    });

    const lastPayment = txResult.createdPayments[txResult.createdPayments.length - 1];

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: txResult.updatedOrder.businessId,
      outletId: txResult.updatedOrder.outletId,
      action: 'payment.collected',
      targetType: 'PAYMENT',
      targetId: lastPayment.id,
      status: 'SUCCESS',
      metadata: {
        orderId: txResult.updatedOrder.id,
        orderNumber: txResult.updatedOrder.orderNumber,
        amountCollected: formatDecimalMoney(incomingTotal),
        paidAmount: formatDecimalMoney(txResult.updatedOrder.paidAmount),
        balanceDue: formatDecimalMoney(txResult.updatedOrder.balanceDue),
        paymentIds: txResult.createdPayments.map((p) => p.id),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    this.eventEmitter?.emit('payment.completed', {
      paymentId: lastPayment.id,
      orderId: txResult.updatedOrder.id,
      orderNumber: txResult.updatedOrder.orderNumber,
      outletId: txResult.updatedOrder.outletId,
      paymentMethod: lastPayment.paymentMethod,
      status: lastPayment.status,
      amount: formatDecimalMoney(incomingTotal),
      paidAmount: formatDecimalMoney(txResult.updatedOrder.paidAmount),
      balanceDue: formatDecimalMoney(txResult.updatedOrder.balanceDue),
      orderCompleted: txResult.updatedOrder.status === OrderStatus.COMPLETED,
      processedAt: now,
    });

    if (txResult.becomesCompleted) {
      this.eventEmitter?.emit('order.completed', {
        orderId: txResult.updatedOrder.id,
        orderNumber: txResult.updatedOrder.orderNumber,
        outletId: txResult.updatedOrder.outletId,
        status: OrderStatus.COMPLETED,
        updatedAt: now,
      });

      if (this.loyaltyService) {
        await this.loyaltyService.earnPointsForCompletedOrder(txResult.updatedOrder.id);
      }
    }

    if (txResult.releasedTable) {
      this.eventEmitter?.emit('table.status_changed', {
        tableId: txResult.releasedTable.id,
        tableNumber: txResult.releasedTable.tableNumber,
        status: TableStatus.CLEANING,
        outletId: txResult.updatedOrder.outletId,
      });
    }

    return {
      orderId: txResult.updatedOrder.id,
      orderNumber: txResult.updatedOrder.orderNumber,
      outletId: txResult.updatedOrder.outletId,
      orderStatus: txResult.updatedOrder.status,
      totalAmount: formatDecimalMoney(txResult.updatedOrder.totalAmount),
      paidAmount: formatDecimalMoney(txResult.updatedOrder.paidAmount),
      balanceDue: formatDecimalMoney(txResult.updatedOrder.balanceDue),
      isFullyPaid: new Prisma.Decimal(txResult.updatedOrder.balanceDue).equals(MONEY_ZERO),
      payments: txResult.createdPayments.map(toPaymentResponse),
    };
  }

  async listOrderPayments(orderId: string, actor: AuthenticatedUser): Promise<PaymentSummary> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        outletId: true,
        orderNumber: true,
        totalAmount: true,
        paidAmount: true,
        balanceDue: true,
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, order.outletId);

    const payments = await this.prisma.payment.findMany({
      where: { orderId },
      orderBy: [{ processedAt: 'asc' }, { createdAt: 'asc' }],
    });

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalAmount: formatDecimalMoney(order.totalAmount),
      paidAmount: formatDecimalMoney(order.paidAmount),
      balanceDue: formatDecimalMoney(order.balanceDue),
      isFullyPaid: new Prisma.Decimal(order.balanceDue).equals(MONEY_ZERO),
      payments: payments.map(toPaymentResponse),
    };
  }

  async listOutletPayments(
    outletId: string,
    query: ListPaymentsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedPaymentsResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }

    const { page, limit, skip } = resolvePagination(query);
    const processedAtFilter = buildDateRangeFilter(query);

    const where: Prisma.PaymentWhereInput = {
      outletId,
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(processedAtFilter ? { processedAt: processedAtFilter } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: [{ processedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      items: items.map(toPaymentResponse),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async voidPayment(
    paymentId: string,
    dto: VoidPaymentDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PaymentResponseDto> {
    const existing = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        outlet: { select: { id: true, businessId: true } },
        refunds: {
          where: {
            status: {
              in: [RefundStatus.PENDING, RefundStatus.APPROVED, RefundStatus.COMPLETED],
            },
          },
          select: { id: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('Payment not found');
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status === PaymentStatus.VOIDED) {
      throw new ConflictException('Payment is already voided');
    }
    if (
      existing.status === PaymentStatus.REFUNDED ||
      existing.status === PaymentStatus.PARTIALLY_REFUNDED ||
      existing.refunds.length > 0 ||
      new Prisma.Decimal(existing.refundedAmount).gt(MONEY_ZERO)
    ) {
      throw new ConflictException(
        'Cannot void a payment after a refund has been requested or issued',
      );
    }
    if (existing.status !== PaymentStatus.COMPLETED) {
      throw new ConflictException(`Cannot void payment in status '${existing.status}'`);
    }

    const now = new Date();
    const voided = await this.prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.VOIDED,
          voidedAt: now,
          voidReason: dto.reason,
          voidedById: actor.id,
        },
      });

      const order = await tx.order.findUniqueOrThrow({
        where: { id: existing.orderId },
        select: { id: true, totalAmount: true, paidAmount: true },
      });

      const nextPaid = Prisma.Decimal.max(
        MONEY_ZERO,
        new Prisma.Decimal(order.paidAmount).minus(existing.amount),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const nextDue = Prisma.Decimal.max(
        MONEY_ZERO,
        new Prisma.Decimal(order.totalAmount).minus(nextPaid),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      await tx.order.update({
        where: { id: order.id },
        data: { paidAmount: nextPaid, balanceDue: nextDue },
      });

      return updatedPayment;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'payment.voided',
      targetType: 'PAYMENT',
      targetId: paymentId,
      status: 'SUCCESS',
      metadata: {
        orderId: existing.orderId,
        amount: formatDecimalMoney(existing.amount),
        reason: dto.reason,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toPaymentResponse(voided);
  }
}
