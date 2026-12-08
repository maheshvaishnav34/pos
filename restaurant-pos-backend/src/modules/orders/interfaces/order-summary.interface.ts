import type {
  KotStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  TaxMode,
} from '../../../generated/prisma/enums.js';

export interface OrderSummarySnapshot {
  id: string;
  orderNumber: string;
  outletId: string;
  businessId: string;
  orderType: OrderType;
  status: OrderStatus;
  taxMode: TaxMode;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  serviceCharge: string;
  roundingAmount: string;
  deliveryFee: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  itemCount: number;
  kotCount: number;
  itemStatuses: OrderItemStatus[];
  kotStatuses: KotStatus[];
}
