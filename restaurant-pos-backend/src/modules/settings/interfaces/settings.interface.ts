import type {
  ConnectorStatus,
  ConnectorType,
  DeviceType,
  OrderRoundingMethod,
  OrderType,
  Prisma,
  TaxMode,
  WebhookDirection,
  WebhookLogStatus,
} from '../../../generated/prisma/client.js';

export interface PosConfigurationView {
  id: string;
  outletId: string;
  defaultOrderType: OrderType;
  autoConfirmOrders: boolean;
  autoSendKot: boolean;
  kotPrintEnabled: boolean;
  receiptPrintEnabled: boolean;
  discountLimit: string;
  voidRequiresManagerPin: boolean;
  taxMode: TaxMode;
  serviceChargePercent: string;
  roundingMethod: OrderRoundingMethod;
  orderNumberPrefix: string;
  invoiceNumberPrefix: string;
  currency: string;
  locale: string;
  preferences: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaxConfigurationView {
  id: string;
  businessId: string;
  taxLabel: string;
  rate: string;
  applicableTo: string;
  isCompound: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeviceRegistrationView {
  id: string;
  outletId: string;
  deviceType: DeviceType;
  deviceName: string;
  deviceCode: string;
  ipAddress: string | null;
  macAddress: string | null;
  printerType: string | null;
  printerWidth: number | null;
  printerIpPort: string | null;
  isOnline: boolean;
  lastHeartbeatAt: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IntegrationConnectorView {
  id: string;
  businessId: string;
  outletId: string | null;
  connectorType: ConnectorType;
  platform: string;
  status: ConnectorStatus;
  hasConfig: boolean;
  maskedConfig: Record<string, unknown>;
  lastHealthCheckAt: Date | null;
  lastHealthStatus: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebhookLogView {
  id: string;
  connectorId: string;
  direction: WebhookDirection;
  eventType: string;
  payload: Prisma.JsonValue;
  status: WebhookLogStatus;
  retryCount: number;
  processedAt: Date | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}
