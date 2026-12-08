import type {
  KotStatus,
  NotificationChannel,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  TableStatus,
} from '../../../generated/prisma/enums.js';

export interface KotNewEventItemPayload {
  id: string;
  menuItemId: string;
  categoryId: string | null;
  name: string;
  variantName: string | null;
  quantity: number;
}

export interface KotNewEventPayload {
  kotId: string;
  kotNumber: string;
  outletId: string;
  stationCode: string | null;
  items: KotNewEventItemPayload[];
  orderId?: string;
  orderNumber: string;
  tableNumber: string | null;
  orderType: OrderType;
  createdAt: Date | string;
}

export interface KotStatusChangedEventPayload {
  kotId: string;
  kotNumber?: string;
  status: KotStatus;
  outletId: string;
  stationCode?: string | null;
  rejectReason?: string | null;
  updatedAt: Date | string;
}

export interface OrderStatusChangedEventPayload {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  outletId: string;
  updatedAt: Date | string;
}

export interface TableStatusChangedEventPayload {
  tableId: string;
  tableNumber?: string | null;
  status: TableStatus;
  outletId: string;
}

export interface PaymentCompletedEventPayload {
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
  processedAt: Date | string;
}

export interface NotificationNewEventPayload {
  id: string;
  userId: string;
  businessId: string | null;
  outletId: string | null;
  type: string;
  title: string;
  body: string;
  channel: NotificationChannel;
  metadata?: unknown;
  createdAt: Date | string;
}

export function buildOutletRoom(outletId: string): string {
  return `outlet:${outletId}`;
}

export function buildStationRoom(outletId: string, stationCode: string): string {
  return `outlet:${outletId}:station:${stationCode.trim().toUpperCase()}`;
}

export function buildUserRoom(userId: string): string {
  return `user:${userId}`;
}
