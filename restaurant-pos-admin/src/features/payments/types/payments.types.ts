export type PaymentMethod =
  'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'PAYMENT_LINK' | 'CREDIT_NOTE' | 'LOYALTY_POINTS' | 'OTHER';

export type PaymentStatus =
  'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'VOIDED';

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'CANCELLED' | 'CREDIT_NOTE';

export type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export type ShiftStatus = 'OPEN' | 'CLOSED';

export interface ShiftPaymentMethodTotal {
  paymentMethod: PaymentMethod;
  count: number;
  amount: string;
}

export interface CashierShift {
  id: string;
  outletId: string;
  cashierId: string;
  status: ShiftStatus;
  openingBalance: string;
  closingBalance: string | null;
  expectedBalance: string | null;
  variance: string | null;
  varianceReason: string | null;
  openedAt: string;
  closedAt: string | null;
  denominations: Record<string, unknown> | null;
  managerApprovedById: string | null;
  paymentSummary?: ShiftPaymentMethodTotal[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  outletId: string;
  orderId: string;
  invoiceId: string | null;
  shiftId: string | null;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  amount: string;
  refundedAmount: string;
  refundableRemaining: string;
  referenceNumber: string | null;
  gatewayTransactionId: string | null;
  notes: string | null;
  processedById: string | null;
  processedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CollectPaymentResult {
  orderId: string;
  orderNumber: string;
  outletId: string;
  orderStatus: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  isFullyPaid: boolean;
  payments: PaymentRecord[];
}

export interface InvoiceItemLine {
  name: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface InvoiceTaxLine {
  taxLabel: string;
  taxRate: string;
  taxableAmount: string;
  taxAmount: string;
}

export interface InvoiceRecord {
  id: string;
  outletId: string;
  orderId: string;
  orderNumber: string | null;
  invoiceNumber: string;
  status: InvoiceStatus;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  serviceCharge: string;
  roundingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  guestName: string | null;
  guestPhone: string | null;
  guestGstin: string | null;
  taxLines: InvoiceTaxLine[];
  itemLines: InvoiceItemLine[];
  outlet?: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    gstin: string | null;
  } | null;
  payments?: PaymentRecord[];
  issuedAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  creditNoteReference: string | null;
  printCount: number;
  lastPrintedAt: string | null;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  outletId: string;
  orderId: string;
  paymentId: string;
  invoiceId: string | null;
  amount: string;
  reason: string;
  status: RefundStatus;
  requestedById: string;
  approvedById: string | null;
  rejectedById: string | null;
  approvalNotes: string | null;
  requestedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface PosOrderItem {
  id: string;
  name: string;
  variantName: string | null;
  quantity: number;
  unitPrice: string;
  taxRate: string;
  discountAmount: string;
  lineTotal: string;
}

export interface PosOrderTaxLine {
  id: string;
  taxLabel: string;
  taxRate: string;
  taxableAmount: string;
  taxAmount: string;
}

export interface PosOrderSummary {
  id: string;
  outletId: string;
  orderNumber: string;
  orderType: string;
  status: string;
  guestName: string | null;
  guestPhone: string | null;
  table?: { id: string; tableNumber: string; displayName: string | null } | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  serviceCharge: string;
  roundingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  items: PosOrderItem[];
  taxLines: PosOrderTaxLine[];
  createdAt: string;
}
