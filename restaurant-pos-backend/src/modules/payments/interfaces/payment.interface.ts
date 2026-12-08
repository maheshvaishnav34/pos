import type { PaymentMethod, PaymentStatus } from '../../../generated/prisma/enums.js';
import type {
  CashierShiftResponseDto,
  PaymentResponseDto,
  RefundResponseDto,
} from '../dto/payment-response.dto.js';

export interface PaymentSummary {
  orderId: string;
  orderNumber: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  isFullyPaid: boolean;
  payments: PaymentResponseDto[];
}

export interface PaginatedPaymentsResult {
  items: PaymentResponseDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginatedRefundsResult {
  items: RefundResponseDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginatedShiftsResult {
  items: CashierShiftResponseDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaymentCompletedDomainEvent {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  outletId: string;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  amount: string;
  paidAmount: string;
  balanceDue: string;
  orderCompleted: boolean;
  processedAt: Date;
}
