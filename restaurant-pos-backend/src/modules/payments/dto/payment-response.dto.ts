import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CashierShift,
  type Invoice,
  type Payment,
  Prisma,
  type Refund,
} from '../../../generated/prisma/client.js';
import {
  InvoiceStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RefundStatus,
  ShiftStatus,
} from '../../../generated/prisma/enums.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type {
  InvoiceItemLineSnapshot,
  InvoiceTaxLineSnapshot,
} from '../interfaces/invoice.interface.js';
import type { ShiftPaymentMethodTotal } from '../interfaces/receipt.interface.js';
import { MONEY_ZERO } from '../utils/payment-query.util.js';

export class PaymentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty()
  orderId!: string;

  @ApiPropertyOptional({ nullable: true })
  invoiceId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  shiftId!: string | null;

  @ApiProperty({ enum: PaymentMethod })
  paymentMethod!: PaymentMethod;

  @ApiProperty({ enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiProperty({ example: '200.00' })
  amount!: string;

  @ApiProperty({ example: '0.00' })
  refundedAmount!: string;

  @ApiProperty({ example: '200.00' })
  refundableRemaining!: string;

  @ApiPropertyOptional({ nullable: true })
  referenceNumber!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gatewayTransactionId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gatewayResponse!: Prisma.JsonValue | null;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiPropertyOptional({ nullable: true })
  processedById!: string | null;

  @ApiProperty()
  processedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  voidedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  voidReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  voidedById!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CollectPaymentResultDto {
  @ApiProperty()
  orderId!: string;

  @ApiProperty({ example: 'ORD-0001' })
  orderNumber!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty({ enum: OrderStatus })
  orderStatus!: OrderStatus;

  @ApiProperty({ example: '200.00' })
  totalAmount!: string;

  @ApiProperty({ example: '200.00' })
  paidAmount!: string;

  @ApiProperty({ example: '0.00' })
  balanceDue!: string;

  @ApiProperty()
  isFullyPaid!: boolean;

  @ApiProperty({ type: [PaymentResponseDto] })
  payments!: PaymentResponseDto[];
}

export class InvoiceOutletHeaderDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  address!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gstin!: string | null;
}

export class InvoiceResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty()
  orderId!: string;

  @ApiPropertyOptional({ nullable: true })
  orderNumber!: string | null;

  @ApiProperty({ example: 'INV-2026-0001' })
  invoiceNumber!: string;

  @ApiProperty({ enum: InvoiceStatus })
  status!: InvoiceStatus;

  @ApiProperty({ example: '190.48' })
  subtotal!: string;

  @ApiProperty({ example: '0.00' })
  discountAmount!: string;

  @ApiProperty({ example: '9.52' })
  taxAmount!: string;

  @ApiProperty({ example: '0.00' })
  serviceCharge!: string;

  @ApiProperty({ example: '0.00' })
  roundingAmount!: string;

  @ApiProperty({ example: '200.00' })
  totalAmount!: string;

  @ApiProperty({ example: '200.00' })
  paidAmount!: string;

  @ApiProperty({ example: '0.00' })
  balanceDue!: string;

  @ApiPropertyOptional({ nullable: true })
  guestName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestPhone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestGstin!: string | null;

  @ApiProperty({ type: [Object] })
  taxLines!: InvoiceTaxLineSnapshot[];

  @ApiProperty({ type: [Object] })
  itemLines!: InvoiceItemLineSnapshot[];

  @ApiPropertyOptional({ type: InvoiceOutletHeaderDto, nullable: true })
  outlet?: InvoiceOutletHeaderDto | null;

  @ApiPropertyOptional({ type: [PaymentResponseDto] })
  payments?: PaymentResponseDto[];

  @ApiProperty()
  issuedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledById!: string | null;

  @ApiPropertyOptional({ nullable: true })
  creditNoteReference!: string | null;

  @ApiProperty()
  printCount!: number;

  @ApiPropertyOptional({ nullable: true })
  lastPrintedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  createdById!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class RefundResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty()
  orderId!: string;

  @ApiProperty()
  paymentId!: string;

  @ApiPropertyOptional({ nullable: true })
  invoiceId!: string | null;

  @ApiProperty({ example: '100.00' })
  amount!: string;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ enum: RefundStatus })
  status!: RefundStatus;

  @ApiProperty()
  requestedById!: string;

  @ApiPropertyOptional({ nullable: true })
  approvedById!: string | null;

  @ApiPropertyOptional({ nullable: true })
  rejectedById!: string | null;

  @ApiPropertyOptional({ nullable: true })
  approvalNotes!: string | null;

  @ApiProperty()
  requestedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  approvedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  rejectedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CashierShiftResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty()
  cashierId!: string;

  @ApiProperty({ enum: ShiftStatus })
  status!: ShiftStatus;

  @ApiProperty({ example: '2000.00' })
  openingBalance!: string;

  @ApiPropertyOptional({ nullable: true, example: '5450.00' })
  closingBalance!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '5400.00' })
  expectedBalance!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '50.00' })
  variance!: string | null;

  @ApiPropertyOptional({ nullable: true })
  varianceReason!: string | null;

  @ApiProperty()
  openedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  closedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  denominations!: Prisma.JsonValue | null;

  @ApiPropertyOptional({ nullable: true })
  managerApprovedById!: string | null;

  @ApiPropertyOptional({ type: [Object] })
  paymentSummary?: ShiftPaymentMethodTotal[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export function toPaymentResponse(payment: Payment): PaymentResponseDto {
  const remaining = Prisma.Decimal.max(
    MONEY_ZERO,
    new Prisma.Decimal(payment.amount).minus(payment.refundedAmount ?? MONEY_ZERO),
  );

  return {
    id: payment.id,
    outletId: payment.outletId,
    orderId: payment.orderId,
    invoiceId: payment.invoiceId,
    shiftId: payment.shiftId,
    paymentMethod: payment.paymentMethod,
    status: payment.status,
    amount: formatDecimalMoney(payment.amount),
    refundedAmount: formatDecimalMoney(payment.refundedAmount ?? MONEY_ZERO),
    refundableRemaining: formatDecimalMoney(remaining),
    referenceNumber: payment.referenceNumber,
    gatewayTransactionId: payment.gatewayTransactionId,
    gatewayResponse: payment.gatewayResponse,
    notes: payment.notes,
    processedById: payment.processedById,
    processedAt: payment.processedAt,
    voidedAt: payment.voidedAt,
    voidReason: payment.voidReason,
    voidedById: payment.voidedById,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export type InvoiceWithRelations = Invoice & {
  order?: { orderNumber: string } | null;
  outlet?: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    gstin: string | null;
  } | null;
  payments?: Payment[];
};

export function toInvoiceResponse(invoice: InvoiceWithRelations): InvoiceResponseDto {
  return {
    id: invoice.id,
    outletId: invoice.outletId,
    orderId: invoice.orderId,
    orderNumber: invoice.order?.orderNumber ?? null,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    subtotal: formatDecimalMoney(invoice.subtotal),
    discountAmount: formatDecimalMoney(invoice.discountAmount),
    taxAmount: formatDecimalMoney(invoice.taxAmount),
    serviceCharge: formatDecimalMoney(invoice.serviceCharge),
    roundingAmount: formatDecimalMoney(invoice.roundingAmount),
    totalAmount: formatDecimalMoney(invoice.totalAmount),
    paidAmount: formatDecimalMoney(invoice.paidAmount),
    balanceDue: formatDecimalMoney(invoice.balanceDue),
    guestName: invoice.guestName,
    guestPhone: invoice.guestPhone,
    guestGstin: invoice.guestGstin,
    taxLines: Array.isArray(invoice.taxLines)
      ? (invoice.taxLines as unknown as InvoiceTaxLineSnapshot[])
      : [],
    itemLines: Array.isArray(invoice.itemLines)
      ? (invoice.itemLines as unknown as InvoiceItemLineSnapshot[])
      : [],
    ...(invoice.outlet !== undefined
      ? {
          outlet: invoice.outlet
            ? {
                id: invoice.outlet.id,
                name: invoice.outlet.name,
                address: invoice.outlet.address,
                phone: invoice.outlet.phone,
                gstin: invoice.outlet.gstin,
              }
            : null,
        }
      : {}),
    ...(invoice.payments !== undefined
      ? { payments: invoice.payments.map(toPaymentResponse) }
      : {}),
    issuedAt: invoice.issuedAt,
    cancelledAt: invoice.cancelledAt,
    cancelReason: invoice.cancelReason,
    cancelledById: invoice.cancelledById,
    creditNoteReference: invoice.creditNoteReference,
    printCount: invoice.printCount,
    lastPrintedAt: invoice.lastPrintedAt,
    createdById: invoice.createdById,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export function toRefundResponse(refund: Refund): RefundResponseDto {
  return {
    id: refund.id,
    outletId: refund.outletId,
    orderId: refund.orderId,
    paymentId: refund.paymentId,
    invoiceId: refund.invoiceId,
    amount: formatDecimalMoney(refund.amount),
    reason: refund.reason,
    status: refund.status,
    requestedById: refund.requestedById,
    approvedById: refund.approvedById,
    rejectedById: refund.rejectedById,
    approvalNotes: refund.approvalNotes,
    requestedAt: refund.requestedAt,
    approvedAt: refund.approvedAt,
    rejectedAt: refund.rejectedAt,
    completedAt: refund.completedAt,
    createdAt: refund.createdAt,
    updatedAt: refund.updatedAt,
  };
}

export function toCashierShiftResponse(
  shift: CashierShift,
  paymentSummary?: ShiftPaymentMethodTotal[],
): CashierShiftResponseDto {
  return {
    id: shift.id,
    outletId: shift.outletId,
    cashierId: shift.cashierId,
    status: shift.status,
    openingBalance: formatDecimalMoney(shift.openingBalance),
    closingBalance:
      shift.closingBalance !== null && shift.closingBalance !== undefined
        ? formatDecimalMoney(shift.closingBalance)
        : null,
    expectedBalance:
      shift.expectedBalance !== null && shift.expectedBalance !== undefined
        ? formatDecimalMoney(shift.expectedBalance)
        : null,
    variance:
      shift.variance !== null && shift.variance !== undefined
        ? formatDecimalMoney(shift.variance)
        : null,
    varianceReason: shift.varianceReason,
    openedAt: shift.openedAt,
    closedAt: shift.closedAt,
    denominations: shift.denominations,
    managerApprovedById: shift.managerApprovedById,
    ...(paymentSummary !== undefined ? { paymentSummary } : {}),
    createdAt: shift.createdAt,
    updatedAt: shift.updatedAt,
  };
}
