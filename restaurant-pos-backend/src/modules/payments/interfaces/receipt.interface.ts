import type { PaymentMethod, ShiftStatus } from '../../../generated/prisma/enums.js';

export interface ReceiptPayload {
  invoiceNumber: string;
  outletName: string;
  outletAddress: string | null;
  outletGstin: string | null;
  orderNumber: string;
  guestName: string | null;
  guestPhone: string | null;
  guestGstin: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  serviceCharge: string;
  roundingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  issuedAt: Date;
  printCount: number;
}

export interface ShiftPaymentMethodTotal {
  paymentMethod: PaymentMethod;
  totalAmount: string;
  transactionCount: number;
}

export interface ShiftSummaryBreakdown {
  shiftId: string;
  status: ShiftStatus;
  openingBalance: string;
  totalCashCollected: string;
  totalCashRefunded: string;
  expectedBalance: string;
  closingBalance: string | null;
  variance: string | null;
  byMethod: ShiftPaymentMethodTotal[];
}
