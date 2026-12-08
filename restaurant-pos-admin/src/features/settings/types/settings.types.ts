export type DefaultOrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'QR_ORDER' | 'PHONE_ORDER';
export type TaxMode = 'EXCLUSIVE' | 'INCLUSIVE';
export type RoundingMethod = 'NONE' | 'NEAREST_5P' | 'NEAREST_RUPEE';

export interface PosConfiguration {
  id: string;
  outletId: string;
  defaultOrderType: DefaultOrderType;
  autoConfirmOrders: boolean;
  autoSendKot: boolean;
  kotPrintEnabled: boolean;
  receiptPrintEnabled: boolean;
  discountLimit: string;
  voidRequiresManagerPin: boolean;
  taxMode: TaxMode;
  serviceChargePercent: string;
  roundingMethod: RoundingMethod;
  orderNumberPrefix: string;
  invoiceNumberPrefix: string;
  currency: string;
  locale: string;
  preferences?: Record<string, unknown> | null;
  createdAt?: string;
  updatedAt?: string;
}

export type UpdatePosConfigurationPayload = Partial<{
  defaultOrderType: DefaultOrderType;
  autoConfirmOrders: boolean;
  autoSendKot: boolean;
  kotPrintEnabled: boolean;
  receiptPrintEnabled: boolean;
  discountLimit: string;
  voidRequiresManagerPin: boolean;
  taxMode: TaxMode;
  serviceChargePercent: string;
  roundingMethod: RoundingMethod;
  orderNumberPrefix: string;
  invoiceNumberPrefix: string;
  currency: string;
  locale: string;
  preferences: Record<string, unknown>;
}>;

export interface ReceiptTemplate {
  id: string;
  outletId?: string;
  templateName: string;
  headerLine1?: string | null;
  headerLine2?: string | null;
  headerLine3?: string | null;
  footerLine1?: string | null;
  footerLine2?: string | null;
  showGstin: boolean;
  showLoyaltyBalance: boolean;
  showFeedbackQr: boolean;
  showOrderNumber: boolean;
  logoUrl?: string | null;
  thermoPrinterWidth: number;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertReceiptTemplatePayload {
  templateName: string;
  headerLine1?: string;
  headerLine2?: string;
  headerLine3?: string;
  footerLine1?: string;
  footerLine2?: string;
  showGstin?: boolean;
  showLoyaltyBalance?: boolean;
  showFeedbackQr?: boolean;
  showOrderNumber?: boolean;
  logoUrl?: string;
  thermoPrinterWidth?: number;
  isDefault?: boolean;
}

export type TaxApplicableTo = 'ALL' | 'FOOD' | 'BEVERAGES' | 'ALCOHOL';

export interface TaxConfig {
  id: string;
  businessId?: string;
  taxLabel: string;
  rate: string;
  applicableTo: TaxApplicableTo;
  isCompound: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertTaxConfigPayload {
  taxLabel: string;
  rate: string;
  applicableTo?: TaxApplicableTo;
  isCompound?: boolean;
  isActive?: boolean;
}

export type DeviceType = 'POS_TERMINAL' | 'KDS' | 'CAPTAIN_APP' | 'PRINTER' | 'CASH_DRAWER';

export interface HardwareDevice {
  id: string;
  outletId: string;
  deviceType: DeviceType;
  deviceName: string;
  deviceCode: string;
  ipAddress?: string | null;
  macAddress?: string | null;
  printerType?: string | null;
  printerWidth?: number | null;
  printerIpPort?: string | null;
  isActive: boolean;
  lastHeartbeatAt?: string | null;
  isOnline: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertDevicePayload {
  deviceType: DeviceType;
  deviceName: string;
  deviceCode: string;
  ipAddress?: string;
  macAddress?: string;
  printerType?: string;
  printerWidth?: number;
  printerIpPort?: string;
  isActive?: boolean;
}

export type ConnectorType =
  'AGGREGATOR' | 'PAYMENT_GATEWAY' | 'ACCOUNTING' | 'SMS' | 'EMAIL' | 'WHATSAPP' | 'CUSTOM';

export type ConnectorStatus = 'ACTIVE' | 'INACTIVE' | 'ERROR';

export interface IntegrationConnector {
  id: string;
  businessId: string;
  outletId?: string | null;
  connectorType: ConnectorType;
  platform: string;
  status: ConnectorStatus;
  hasConfig: boolean;
  maskedConfig: Record<string, unknown>;
  lastHealthCheckAt?: string | null;
  lastHealthStatus?: string | null;
  errorMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertIntegrationPayload {
  outletId?: string;
  connectorType: ConnectorType;
  platform: string;
  status?: ConnectorStatus;
  config?: Record<string, unknown>;
}

export interface WebhookEventLog {
  id: string;
  connectorId: string;
  eventType?: string | null;
  status?: string | null;
  httpStatus?: number | null;
  payload?: unknown;
  responseBody?: unknown;
  errorMessage?: string | null;
  receivedAt?: string | null;
  createdAt: string;
}
