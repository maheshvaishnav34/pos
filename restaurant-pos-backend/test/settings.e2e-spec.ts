import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { hashPassword } from '../src/common/utils/crypto.util.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  BusinessDateStatus,
  BusinessStatus,
  ConnectorStatus,
  ConnectorType,
  DeviceType,
  DiscountType,
  MenuItemType,
  MenuRecordStatus,
  OrderItemStatus,
  OrderRoundingMethod,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  Prisma,
  RoleScope,
  TaxMode,
  UserStatus,
  WebhookDirection,
  WebhookLogStatus,
} from '../src/generated/prisma/client.js';
import {
  SYSTEM_PERMISSIONS_CATALOG,
  SYSTEM_ROLES_CATALOG,
} from '../src/modules/roles/constants/rbac-catalog.js';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '3000';
  process.env.DATABASE_URL =
    'postgresql://test_user:test_pass@localhost:5432/test_db?schema=public';
  process.env.REDIS_HOST = 'localhost';
  process.env.REDIS_PORT = '6379';
  process.env.JWT_SECRET = 'test-access-secret-key-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';
  process.env.FRONTEND_URL = 'http://localhost:3001';
  process.env.SWAGGER_ENABLED = 'false';
  process.env.THROTTLE_LIMIT = '500';
});

import { AppModule } from '../src/app.module.js';

interface MemPosConfiguration {
  id: string;
  outletId: string;
  defaultOrderType: OrderType;
  autoConfirmOrders: boolean;
  autoSendKot: boolean;
  kotPrintEnabled: boolean;
  receiptPrintEnabled: boolean;
  discountLimit: Prisma.Decimal;
  voidRequiresManagerPin: boolean;
  taxMode: TaxMode;
  serviceChargePercent: Prisma.Decimal;
  roundingMethod: OrderRoundingMethod;
  orderNumberPrefix: string;
  invoiceNumberPrefix: string;
  currency: string;
  locale: string;
  preferences: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemReceiptTemplate {
  id: string;
  outletId: string;
  templateName: string;
  headerLine1: string | null;
  headerLine2: string | null;
  headerLine3: string | null;
  footerLine1: string | null;
  footerLine2: string | null;
  showGstin: boolean;
  showLoyaltyBalance: boolean;
  showFeedbackQr: boolean;
  showOrderNumber: boolean;
  logoUrl: string | null;
  thermoPrinterWidth: number;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemTaxConfiguration {
  id: string;
  businessId: string;
  taxLabel: string;
  rate: Prisma.Decimal;
  applicableTo: string;
  isCompound: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemDeviceRegistration {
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

interface MemIntegrationConnector {
  id: string;
  businessId: string;
  outletId: string | null;
  connectorType: ConnectorType;
  platform: string;
  status: ConnectorStatus;
  config: Prisma.JsonValue;
  lastHealthCheckAt: Date | null;
  lastHealthStatus: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemWebhookLog {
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

interface MemOrder {
  id: string;
  businessId: string;
  outletId: string;
  orderNumber: string;
  orderType: OrderType;
  status: OrderStatus;
  taxMode: TaxMode;
  tableId: string | null;
  sectionId: string | null;
  customerId: string | null;
  channelId: string | null;
  guestName: string | null;
  guestPhone: string | null;
  guestCount: number | null;
  deliveryAddress: Prisma.JsonValue | null;
  deliveryFee: Prisma.Decimal;
  aggregatorOrderId: string | null;
  aggregatorPlatform: string | null;
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  serviceCharge: Prisma.Decimal;
  roundingAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  balanceDue: Prisma.Decimal;
  notes: string | null;
  internalNotes: string | null;
  confirmedAt: Date | null;
  preparedAt: Date | null;
  servedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  voidedAt: Date | null;
  voidReason: string | null;
  voidedById: string | null;
  assignedCaptainId: string | null;
  cashierId: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

class InMemorySettingsPrisma {
  businesses: Array<{
    id: string;
    name: string;
    code: string;
    status: BusinessStatus;
    isActive: boolean;
  }> = [];
  businessSettings: Array<{ businessId: string; defaultCurrency: string; timezone: string }> = [];
  outlets: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    outletType: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
    gstin: string | null;
    openingTime: string | null;
    closingTime: string | null;
    timezone: string;
    status: OutletStatus;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  outletSettings: Array<{
    id: string;
    outletId: string;
    timezone: string;
    operationalStatus: OutletOperationalStatus;
    preferences: Prisma.JsonValue | null;
    gstin: string | null;
    address: string | null;
  }> = [];
  users: Array<{
    id: string;
    name: string;
    email: string;
    username: string;
    phone: string | null;
    passwordHash: string;
    status: UserStatus;
    lastLoginAt: Date | null;
    passwordChangedAt: Date | null;
  }> = [];
  permissions: Array<{
    id: string;
    code: string;
    name: string;
    module: string;
    isSystem: boolean;
  }> = [];
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scope: RoleScope;
    hierarchyLevel: number;
    isSystem: boolean;
    isActive: boolean;
  }> = [];
  rolePermissions: Array<{ roleId: string; permissionId: string }> = [];
  businessUsers: Array<{
    userId: string;
    businessId: string;
    isOwner: boolean;
    isActive: boolean;
  }> = [];
  userRoles: Array<{
    userId: string;
    roleId: string;
    businessId: string | null;
    outletId: string | null;
  }> = [];
  userOutletAccess: Array<{ id: string; userId: string; outletId: string; isActive: boolean }> = [];
  refreshTokens: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByTokenId: string | null;
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: Date;
  }> = [];

  menuCategories: Array<{ id: string; businessId: string; name: string }> = [];
  menuItems: Array<{
    id: string;
    businessId: string;
    categoryId: string;
    name: string;
    sku: string | null;
    itemType: MenuItemType;
    basePrice: Prisma.Decimal;
    taxClassCode: string | null;
    status: MenuRecordStatus;
  }> = [];
  outletOrderSequences: Array<{ outletId: string; lastOrderSeq: number; lastKotSeq: number }> = [];
  orders: MemOrder[] = [];
  orderItems: Array<{
    id: string;
    orderId: string;
    menuItemId: string;
    variantId: string | null;
    categoryId: string | null;
    name: string;
    variantName: string | null;
    sku: string | null;
    taxClassCode: string | null;
    quantity: number;
    unitPrice: Prisma.Decimal;
    taxRate: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    status: OrderItemStatus;
    kotId: string | null;
    notes: string | null;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  orderDiscounts: Array<{
    id: string;
    orderId: string;
    discountType: DiscountType;
    label: string;
    code: string | null;
    targetItemId: string | null;
    percentage: Prisma.Decimal | null;
    discountAmount: Prisma.Decimal;
    approvedById: string | null;
    approvalReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  orderTaxLines: Array<{
    id: string;
    orderId: string;
    taxLabel: string;
    taxRate: Prisma.Decimal;
    taxableAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    createdAt: Date;
  }> = [];
  businessDates: Array<{
    id: string;
    outletId: string;
    businessDate: Date;
    status: BusinessDateStatus;
  }> = [];

  posConfigurations: MemPosConfiguration[] = [];
  receiptTemplates: MemReceiptTemplate[] = [];
  taxConfigurations: MemTaxConfiguration[] = [];
  deviceRegistrations: MemDeviceRegistration[] = [];
  integrationConnectors: MemIntegrationConnector[] = [];
  webhookLogs: MemWebhookLog[] = [];

  private hydrateUser(u: InMemorySettingsPrisma['users'][number]) {
    return {
      ...u,
      businessUsers: this.businessUsers
        .filter((bu) => bu.userId === u.id)
        .map((bu) => ({
          ...bu,
          business: this.businesses.find((b) => b.id === bu.businessId)!,
        })),
      outletAccesses: this.userOutletAccess
        .filter((oa) => oa.userId === u.id)
        .map((oa) => ({
          ...oa,
          outlet: this.outlets.find((o) => o.id === oa.outletId)!,
        })),
      userRoles: this.userRoles
        .filter((ur) => ur.userId === u.id)
        .map((ur) => {
          const role = this.roles.find((r) => r.id === ur.roleId)!;
          return {
            ...ur,
            role: {
              ...role,
              rolePermissions: this.rolePermissions
                .filter((rp) => rp.roleId === role.id)
                .map((rp) => ({
                  ...rp,
                  permission: this.permissions.find((p) => p.id === rp.permissionId)!,
                })),
            },
          };
        }),
    };
  }

  private hydrateOrder(o: MemOrder) {
    return {
      ...o,
      table: null,
      outlet: {
        ...this.outlets.find((x) => x.id === o.outletId),
        settings: this.outletSettings.find((s) => s.outletId === o.outletId) ?? null,
      },
      items: this.orderItems
        .filter((i) => i.orderId === o.id)
        .map((i) => ({ ...i, modifiers: [] })),
      discounts: this.orderDiscounts.filter((d) => d.orderId === o.id),
      taxLines: this.orderTaxLines.filter((t) => t.orderId === o.id),
      kots: [],
    };
  }

  asPrismaService(): PrismaService {
    const prismaObj = {
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(prismaObj),
      auditLog: {
        create: ({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({ id: randomUUID(), createdAt: new Date(), ...data }),
        findMany: () => Promise.resolve([]),
      },
      business: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const b = this.businesses.find((x) => x.id === where.id);
          if (!b) return Promise.resolve(null);
          return Promise.resolve({
            ...b,
            settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
          });
        },
      },
      outlet: {
        findUnique: ({
          where,
        }: {
          where: { id?: string; businessId_code?: { businessId: string; code: string } };
        }) => {
          const o = this.outlets.find((x) =>
            where.id
              ? x.id === where.id
              : where.businessId_code
                ? x.businessId === where.businessId_code.businessId &&
                  x.code === where.businessId_code.code
                : false,
          );
          if (!o) return Promise.resolve(null);
          const biz = this.businesses.find((b) => b.id === o.businessId)!;
          return Promise.resolve({
            ...o,
            business: {
              id: biz.id,
              name: biz.name,
              code: biz.code,
              status: biz.status,
              settings: this.businessSettings.find((s) => s.businessId === biz.id) ?? null,
            },
            settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
            posConfiguration: this.posConfigurations.find((c) => c.outletId === o.id) ?? null,
          });
        },
        findFirst: ({ where }: { where: { id?: string; businessId?: string } }) => {
          const o = this.outlets.find(
            (x) =>
              (!where.id || x.id === where.id) &&
              (!where.businessId || x.businessId === where.businessId),
          );
          return Promise.resolve(o ?? null);
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const outlet = {
            id: randomUUID(),
            businessId: String(data.businessId),
            name: String(data.name),
            code: String(data.code),
            outletType: (data.outletType as string | null) ?? null,
            email: (data.email as string | null) ?? null,
            phone: (data.phone as string | null) ?? null,
            address: (data.address as string | null) ?? null,
            city: (data.city as string | null) ?? null,
            state: (data.state as string | null) ?? null,
            country: (data.country as string | null) ?? null,
            postalCode: (data.postalCode as string | null) ?? null,
            gstin: (data.gstin as string | null) ?? null,
            openingTime: (data.openingTime as string | null) ?? null,
            closingTime: (data.closingTime as string | null) ?? null,
            timezone: (data.timezone as string | undefined) ?? 'UTC',
            status: (data.status as OutletStatus) ?? OutletStatus.ACTIVE,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          this.outlets.push(outlet);
          const biz = this.businesses.find((b) => b.id === outlet.businessId)!;
          return Promise.resolve({
            ...outlet,
            business: { id: biz.id, name: biz.name, code: biz.code, status: biz.status },
          });
        },
      },
      outletSettings: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const s = {
            id: randomUUID(),
            outletId: String(data.outletId),
            timezone: (data.timezone as string | undefined) ?? 'UTC',
            operationalStatus:
              (data.operationalStatus as OutletOperationalStatus) ?? OutletOperationalStatus.OPEN,
            preferences: null,
            gstin: (data.gstin as string | null) ?? null,
            address: (data.address as string | null) ?? null,
          };
          this.outletSettings.push(s);
          return Promise.resolve(s);
        },
      },
      posConfiguration: {
        findUnique: ({ where }: { where: { outletId: string } }) =>
          Promise.resolve(
            this.posConfigurations.find((c) => c.outletId === where.outletId) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemPosConfiguration = {
            id: randomUUID(),
            outletId: String(data.outletId),
            defaultOrderType: (data.defaultOrderType as OrderType) ?? OrderType.DINE_IN,
            autoConfirmOrders: Boolean(data.autoConfirmOrders ?? false),
            autoSendKot: Boolean(data.autoSendKot ?? false),
            kotPrintEnabled: Boolean(data.kotPrintEnabled ?? true),
            receiptPrintEnabled: Boolean(data.receiptPrintEnabled ?? true),
            discountLimit: new Prisma.Decimal(
              (data.discountLimit as string | Prisma.Decimal) ?? '10.00',
            ),
            voidRequiresManagerPin: Boolean(data.voidRequiresManagerPin ?? true),
            taxMode: (data.taxMode as TaxMode) ?? TaxMode.EXCLUSIVE,
            serviceChargePercent: new Prisma.Decimal(
              (data.serviceChargePercent as string | Prisma.Decimal) ?? '0.00',
            ),
            roundingMethod:
              (data.roundingMethod as OrderRoundingMethod) ?? OrderRoundingMethod.NONE,
            orderNumberPrefix: (data.orderNumberPrefix as string | undefined) ?? 'ORD',
            invoiceNumberPrefix: (data.invoiceNumberPrefix as string | undefined) ?? 'INV',
            currency: (data.currency as string | undefined) ?? 'INR',
            locale: (data.locale as string | undefined) ?? 'en-IN',
            preferences: (data.preferences as Prisma.JsonValue | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.posConfigurations.push(row);
          return Promise.resolve(row);
        },
        update: ({
          where,
          data,
        }: {
          where: { outletId: string };
          data: Record<string, unknown>;
        }) => {
          const row = this.posConfigurations.find((c) => c.outletId === where.outletId)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
      receiptTemplate: {
        findMany: ({ where }: { where: { outletId: string } }) =>
          Promise.resolve(this.receiptTemplates.filter((t) => t.outletId === where.outletId)),
        findFirst: ({ where }: { where: { id?: string; outletId?: string } }) =>
          Promise.resolve(
            this.receiptTemplates.find(
              (t) =>
                (!where.id || t.id === where.id) &&
                (!where.outletId || t.outletId === where.outletId),
            ) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemReceiptTemplate = {
            id: randomUUID(),
            outletId: String(data.outletId),
            templateName: String(data.templateName),
            headerLine1: (data.headerLine1 as string | null) ?? null,
            headerLine2: (data.headerLine2 as string | null) ?? null,
            headerLine3: (data.headerLine3 as string | null) ?? null,
            footerLine1: (data.footerLine1 as string | null) ?? null,
            footerLine2: (data.footerLine2 as string | null) ?? null,
            showGstin: Boolean(data.showGstin ?? true),
            showLoyaltyBalance: Boolean(data.showLoyaltyBalance ?? false),
            showFeedbackQr: Boolean(data.showFeedbackQr ?? false),
            showOrderNumber: Boolean(data.showOrderNumber ?? true),
            logoUrl: (data.logoUrl as string | null) ?? null,
            thermoPrinterWidth: Number(data.thermoPrinterWidth ?? 80),
            isDefault: Boolean(data.isDefault ?? false),
            createdAt: now,
            updatedAt: now,
          };
          this.receiptTemplates.push(row);
          return Promise.resolve(row);
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { outletId?: string; isDefault?: boolean; id?: { not?: string } };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const t of this.receiptTemplates) {
            if (where.outletId && t.outletId !== where.outletId) continue;
            if (where.isDefault !== undefined && t.isDefault !== where.isDefault) continue;
            if (where.id?.not && t.id === where.id.not) continue;
            Object.assign(t, data);
            count += 1;
          }
          return Promise.resolve({ count });
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.receiptTemplates.find((t) => t.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
        delete: ({ where }: { where: { id: string } }) => {
          this.receiptTemplates = this.receiptTemplates.filter((t) => t.id !== where.id);
          return Promise.resolve({ id: where.id });
        },
      },
      taxConfiguration: {
        findMany: ({
          where,
        }: {
          where: { businessId?: string; applicableTo?: string; isActive?: boolean };
        }) =>
          Promise.resolve(
            this.taxConfigurations.filter(
              (tc) =>
                (!where.businessId || tc.businessId === where.businessId) &&
                (!where.applicableTo || tc.applicableTo === where.applicableTo) &&
                (where.isActive === undefined || tc.isActive === where.isActive),
            ),
          ),
        findFirst: ({ where }: { where: { id?: string; businessId?: string } }) =>
          Promise.resolve(
            this.taxConfigurations.find(
              (tc) =>
                (!where.id || tc.id === where.id) &&
                (!where.businessId || tc.businessId === where.businessId),
            ) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemTaxConfiguration = {
            id: randomUUID(),
            businessId: String(data.businessId),
            taxLabel: String(data.taxLabel),
            rate: new Prisma.Decimal(data.rate as string | Prisma.Decimal),
            applicableTo: (data.applicableTo as string | undefined) ?? 'ALL',
            isCompound: Boolean(data.isCompound ?? false),
            isActive: Boolean(data.isActive ?? true),
            createdAt: now,
            updatedAt: now,
          };
          this.taxConfigurations.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.taxConfigurations.find((tc) => tc.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
        delete: ({ where }: { where: { id: string } }) => {
          this.taxConfigurations = this.taxConfigurations.filter((tc) => tc.id !== where.id);
          return Promise.resolve({ id: where.id });
        },
      },
      deviceRegistration: {
        findMany: ({ where }: { where: { outletId: string } }) =>
          Promise.resolve(this.deviceRegistrations.filter((d) => d.outletId === where.outletId)),
        findFirst: ({
          where,
        }: {
          where: { id?: string; outletId?: string; deviceCode?: string };
        }) =>
          Promise.resolve(
            this.deviceRegistrations.find(
              (d) =>
                (!where.id || d.id === where.id) &&
                (!where.outletId || d.outletId === where.outletId) &&
                (!where.deviceCode || d.deviceCode === where.deviceCode),
            ) ?? null,
          ),
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.deviceRegistrations.find((d) => d.id === where.id) ?? null),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemDeviceRegistration = {
            id: randomUUID(),
            outletId: String(data.outletId),
            deviceType: data.deviceType as DeviceType,
            deviceName: String(data.deviceName),
            deviceCode: String(data.deviceCode),
            ipAddress: (data.ipAddress as string | null) ?? null,
            macAddress: (data.macAddress as string | null) ?? null,
            printerType: (data.printerType as string | null) ?? null,
            printerWidth: (data.printerWidth as number | null) ?? null,
            printerIpPort: (data.printerIpPort as string | null) ?? null,
            isOnline: Boolean(data.isOnline ?? false),
            lastHeartbeatAt: null,
            isActive: Boolean(data.isActive ?? true),
            createdAt: now,
            updatedAt: now,
          };
          this.deviceRegistrations.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.deviceRegistrations.find((d) => d.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
        updateMany: ({
          where,
          data,
        }: {
          where: {
            outletId?: string;
            isOnline?: boolean;
            OR?: Array<{ lastHeartbeatAt?: { lt: Date } | null }>;
          };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const d of this.deviceRegistrations) {
            if (where.outletId && d.outletId !== where.outletId) continue;
            if (where.isOnline !== undefined && d.isOnline !== where.isOnline) continue;
            const stale = where.OR?.some((cond) => {
              if (cond.lastHeartbeatAt === null) return d.lastHeartbeatAt === null;
              if (cond.lastHeartbeatAt?.lt && d.lastHeartbeatAt) {
                return d.lastHeartbeatAt < cond.lastHeartbeatAt.lt;
              }
              return false;
            });
            if (stale) {
              Object.assign(d, data);
              count += 1;
            }
          }
          return Promise.resolve({ count });
        },
      },
      integrationConnector: {
        findMany: ({ where }: { where: { businessId: string } }) =>
          Promise.resolve(
            this.integrationConnectors.filter((c) => c.businessId === where.businessId),
          ),
        findFirst: ({ where }: { where: { id?: string; businessId?: string } }) =>
          Promise.resolve(
            this.integrationConnectors.find(
              (c) =>
                (!where.id || c.id === where.id) &&
                (!where.businessId || c.businessId === where.businessId),
            ) ?? null,
          ),
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.integrationConnectors.find((c) => c.id === where.id) ?? null),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemIntegrationConnector = {
            id: randomUUID(),
            businessId: String(data.businessId),
            outletId: (data.outletId as string | null) ?? null,
            connectorType: data.connectorType as ConnectorType,
            platform: String(data.platform),
            status: (data.status as ConnectorStatus) ?? ConnectorStatus.ACTIVE,
            config: data.config as Prisma.JsonValue,
            lastHealthCheckAt: null,
            lastHealthStatus: null,
            errorMessage: null,
            createdAt: now,
            updatedAt: now,
          };
          this.integrationConnectors.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.integrationConnectors.find((c) => c.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
      webhookLog: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemWebhookLog = {
            id: randomUUID(),
            connectorId: String(data.connectorId),
            direction: data.direction as WebhookDirection,
            eventType: String(data.eventType),
            payload: data.payload as Prisma.JsonValue,
            status: data.status as WebhookLogStatus,
            retryCount: Number(data.retryCount ?? 0),
            processedAt: (data.processedAt as Date | null) ?? null,
            errorMessage: (data.errorMessage as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.webhookLogs.push(row);
          return Promise.resolve(row);
        },
        findMany: ({ where }: { where?: { connectorId?: string } } = {}) =>
          Promise.resolve(
            this.webhookLogs.filter(
              (l) => !where?.connectorId || l.connectorId === where.connectorId,
            ),
          ),
        count: ({ where }: { where?: { connectorId?: string } } = {}) =>
          Promise.resolve(
            this.webhookLogs.filter(
              (l) => !where?.connectorId || l.connectorId === where.connectorId,
            ).length,
          ),
      },
      user: {
        findFirst: ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; username?: string }> };
        }) => {
          const u = this.users.find((x) =>
            where.OR?.some((c) => c.email === x.email || c.username === x.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const u = this.users.find((x) => x.id === where.id);
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const u = this.users.find((x) => x.id === where.id)!;
          Object.assign(u, data);
          return Promise.resolve(this.hydrateUser(u));
        },
      },
      refreshToken: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const rt = {
            id: randomUUID(),
            userId: String(data.userId),
            tokenHash: String(data.tokenHash),
            expiresAt: data.expiresAt as Date,
            revokedAt: null,
            replacedByTokenId: null,
            userAgent: null,
            ipAddress: null,
            createdAt: new Date(),
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
      },
      menuCategory: {
        findMany: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.menuCategories.filter(
              (c) => !where?.businessId || c.businessId === where.businessId,
            ),
          ),
      },
      menuItem: {
        findFirst: ({ where }: { where?: { id?: string; businessId?: string } } = {}) => {
          const mi = this.menuItems.find(
            (m) =>
              (!where?.id || m.id === where.id) &&
              (!where?.businessId || m.businessId === where.businessId),
          );
          if (!mi) return Promise.resolve(null);
          return Promise.resolve({ ...mi, variants: [], modifierLinks: [] });
        },
      },
      outletMenuItem: { findUnique: () => Promise.resolve(null) },
      menuAvailability: { findFirst: () => Promise.resolve(null) },
      menuPrice: { findMany: () => Promise.resolve([]) },
      menuChannelItem: { findUnique: () => Promise.resolve(null) },
      menuSchedule: { findMany: () => Promise.resolve([]) },
      businessDate: { findUnique: () => Promise.resolve(null) },
      outletOrderSequence: {
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletId: string };
          create: { outletId: string; lastOrderSeq: number; lastKotSeq: number };
          update: { lastOrderSeq?: { increment: number } };
        }) => {
          let seq = this.outletOrderSequences.find((s) => s.outletId === where.outletId);
          if (!seq) {
            seq = {
              outletId: where.outletId,
              lastOrderSeq: create.lastOrderSeq,
              lastKotSeq: create.lastKotSeq,
            };
            this.outletOrderSequences.push(seq);
          } else if (update.lastOrderSeq?.increment) {
            seq.lastOrderSeq += update.lastOrderSeq.increment;
          }
          return Promise.resolve({ ...seq });
        },
      },
      order: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const order: MemOrder = {
            id: randomUUID(),
            businessId: String(data.businessId),
            outletId: String(data.outletId),
            orderNumber: String(data.orderNumber),
            orderType: data.orderType as OrderType,
            status: (data.status as OrderStatus) ?? OrderStatus.DRAFT,
            taxMode: (data.taxMode as TaxMode) ?? TaxMode.EXCLUSIVE,
            tableId: null,
            sectionId: null,
            customerId: null,
            channelId: null,
            guestName: null,
            guestPhone: null,
            guestCount: (data.guestCount as number | null) ?? null,
            deliveryAddress: null,
            deliveryFee: new Prisma.Decimal((data.deliveryFee as string | Prisma.Decimal) ?? '0'),
            aggregatorOrderId: null,
            aggregatorPlatform: null,
            subtotal: new Prisma.Decimal('0'),
            discountAmount: new Prisma.Decimal('0'),
            taxAmount: new Prisma.Decimal('0'),
            serviceCharge: new Prisma.Decimal(
              (data.serviceCharge as string | Prisma.Decimal) ?? '0',
            ),
            roundingAmount: new Prisma.Decimal('0'),
            totalAmount: new Prisma.Decimal((data.totalAmount as string | Prisma.Decimal) ?? '0'),
            paidAmount: new Prisma.Decimal('0'),
            balanceDue: new Prisma.Decimal((data.balanceDue as string | Prisma.Decimal) ?? '0'),
            notes: null,
            internalNotes: null,
            confirmedAt: null,
            preparedAt: null,
            servedAt: null,
            completedAt: null,
            cancelledAt: null,
            cancelReason: null,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            assignedCaptainId: null,
            cashierId: null,
            createdById: String(data.createdById),
            createdAt: now,
            updatedAt: now,
          };
          this.orders.push(order);
          return Promise.resolve(this.hydrateOrder(order));
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const o = this.orders.find((x) => x.id === where.id);
          return Promise.resolve(o ? this.hydrateOrder(o) : null);
        },
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) => {
          const o = this.orders.find(
            (x) =>
              (!where?.id || x.id === where.id) &&
              (!where?.outletId || x.outletId === where.outletId),
          );
          return Promise.resolve(o ? this.hydrateOrder(o) : null);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const o = this.orders.find((x) => x.id === where.id)!;
          Object.assign(o, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateOrder(o));
        },
      },
      orderItem: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const item = {
            id: randomUUID(),
            orderId: String(data.orderId),
            menuItemId: String(data.menuItemId),
            variantId: null,
            categoryId: (data.categoryId as string | null) ?? null,
            name: String(data.name),
            variantName: null,
            sku: null,
            taxClassCode: null,
            quantity: Number(data.quantity),
            unitPrice: new Prisma.Decimal(data.unitPrice as string | Prisma.Decimal),
            taxRate: new Prisma.Decimal('0'),
            discountAmount: new Prisma.Decimal('0'),
            lineTotal: new Prisma.Decimal(data.lineTotal as string | Prisma.Decimal),
            status: OrderItemStatus.PENDING,
            kotId: null,
            notes: null,
            sortOrder: 0,
            createdAt: now,
            updatedAt: now,
          };
          this.orderItems.push(item);
          return Promise.resolve({ ...item, modifiers: [] });
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const item = this.orderItems.find((i) => i.id === where.id)!;
          Object.assign(item, data);
          return Promise.resolve(item);
        },
      },
      orderDiscount: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            orderId: String(data.orderId),
            discountType: data.discountType as DiscountType,
            label: String(data.label),
            code: (data.code as string | null) ?? null,
            targetItemId: (data.targetItemId as string | null) ?? null,
            percentage:
              data.percentage !== undefined && data.percentage !== null
                ? new Prisma.Decimal(data.percentage as string | Prisma.Decimal)
                : null,
            discountAmount: new Prisma.Decimal(data.discountAmount as string | Prisma.Decimal),
            approvedById: (data.approvedById as string | null) ?? null,
            approvalReason: (data.approvalReason as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.orderDiscounts.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.orderDiscounts.find((d) => d.id === where.id)!;
          Object.assign(row, data);
          return Promise.resolve(row);
        },
      },
      orderTaxLine: {
        deleteMany: ({ where }: { where: { orderId: string } }) => {
          this.orderTaxLines = this.orderTaxLines.filter((t) => t.orderId !== where.orderId);
          return Promise.resolve({ count: 0 });
        },
        createMany: ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const t of data) {
            this.orderTaxLines.push({
              id: randomUUID(),
              orderId: String(t.orderId),
              taxLabel: String(t.taxLabel),
              taxRate: new Prisma.Decimal(t.taxRate as string | Prisma.Decimal),
              taxableAmount: new Prisma.Decimal(t.taxableAmount as string | Prisma.Decimal),
              taxAmount: new Prisma.Decimal(t.taxAmount as string | Prisma.Decimal),
              createdAt: now,
            });
          }
          return Promise.resolve({ count: data.length });
        },
      },
    };

    return prismaObj as unknown as PrismaService;
  }
}

describe('Settings, Configuration & Integrations Hub (Step 14 E2E)', () => {
  let app: INestApplication;
  let store: InMemorySettingsPrisma;
  let ownerToken: string;
  let cashierToken: string;

  const businessId = randomUUID();
  const ownerId = randomUUID();
  const cashierId = randomUUID();
  const categoryId = randomUUID();
  const menuItemId = randomUUID();

  async function loginAs(username: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier: username, password: 'Password123!' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemorySettingsPrisma();

    for (const perm of SYSTEM_PERMISSIONS_CATALOG) {
      store.permissions.push({
        id: randomUUID(),
        code: perm.code,
        name: perm.name,
        module: perm.module,
        isSystem: perm.isSystem,
      });
    }
    const permIdByCode = new Map(store.permissions.map((p) => [p.code, p.id]));
    const roleIdByCode = new Map<string, string>();

    for (const roleDef of SYSTEM_ROLES_CATALOG) {
      const roleId = randomUUID();
      roleIdByCode.set(roleDef.code, roleId);
      store.roles.push({
        id: roleId,
        code: roleDef.code,
        name: roleDef.name,
        scope: roleDef.scope,
        hierarchyLevel: roleDef.hierarchyLevel,
        isSystem: roleDef.isSystem,
        isActive: true,
      });
      for (const permCode of roleDef.permissions) {
        const permId = permIdByCode.get(permCode);
        if (permId) {
          store.rolePermissions.push({ roleId, permissionId: permId });
        }
      }
    }

    store.businesses.push({
      id: businessId,
      name: 'Settings Test Biz',
      code: 'SET-BIZ',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({ businessId, defaultCurrency: 'INR', timezone: 'UTC' });

    const pwdHash = await hashPassword('Password123!');
    store.users.push(
      {
        id: ownerId,
        name: 'Business Owner',
        email: 'setowner@test.com',
        username: 'setowner',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierId,
        name: 'Cashier User',
        email: 'setcashier@test.com',
        username: 'setcashier',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );
    store.businessUsers.push(
      { userId: ownerId, businessId, isOwner: true, isActive: true },
      { userId: cashierId, businessId, isOwner: false, isActive: true },
    );
    store.userRoles.push(
      {
        userId: ownerId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId,
        outletId: null,
      },
      {
        userId: cashierId,
        roleId: roleIdByCode.get('CASHIER')!,
        businessId,
        outletId: null,
      },
    );

    store.menuCategories.push({ id: categoryId, businessId, name: 'Main Course' });
    store.menuItems.push({
      id: menuItemId,
      businessId,
      categoryId,
      name: 'Butter Paneer',
      sku: 'BP-01',
      itemType: MenuItemType.VEG,
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: null,
      status: MenuRecordStatus.ACTIVE,
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.asPrismaService())
      .compile();

    const expressApp = moduleFixture.createNestApplication<NestExpressApplication>();
    expressApp.set('trust proxy', 1);
    expressApp.use(helmet());
    expressApp.use(cookieParser());
    expressApp.setGlobalPrefix('api/v1');
    expressApp.useGlobalPipes(createGlobalValidationPipe());
    await expressApp.listen(0);

    app = expressApp;
    ownerToken = await loginAs('setowner', '10.94.0.1');
    cashierToken = await loginAs('setcashier', '10.94.0.2');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('auto-creates POS config & receipt template on outlet create, enforces configured taxes & discount limits, and handles devices & encrypted integrations', async () => {
    // 1. Create outlet -> auto-creates PosConfiguration and default ReceiptTemplate
    const outletRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/outlets`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        outletName: 'Indiranagar Flagship',
        outletCode: 'IND_01',
        address: '100 Feet Road, Bengaluru',
      })
      .expect(201);

    const newOutletId = (outletRes.body as { data: { id: string } }).data.id;

    // Grant cashier access to new outlet for discount enforcement check
    store.userOutletAccess.push({
      id: randomUUID(),
      userId: cashierId,
      outletId: newOutletId,
      isActive: true,
    });

    const posRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${newOutletId}/settings/pos`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const posConfig = (
      posRes.body as {
        data: { discountLimit: string; taxMode: TaxMode; orderNumberPrefix: string };
      }
    ).data;
    expect(posConfig.discountLimit).toBe('10.00');
    expect(posConfig.taxMode).toBe(TaxMode.EXCLUSIVE);
    expect(posConfig.orderNumberPrefix).toBe('ORD');

    const tplRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${newOutletId}/settings/receipt-templates`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const templates = (tplRes.body as { data: Array<{ isDefault: boolean; templateName: string }> })
      .data;
    expect(templates).toHaveLength(1);
    expect(templates[0]?.isDefault).toBe(true);

    // 2. Configure business-level taxes (CGST 9% + SGST 9% = 18%) -> create order -> verify 18% tax applied
    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/settings/tax`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ taxLabel: 'CGST', rate: '9.00', applicableTo: 'ALL' })
      .expect(201);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/settings/tax`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ taxLabel: 'SGST', rate: '9.00', applicableTo: 'ALL' })
      .expect(201);

    const orderRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${newOutletId}/orders`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        guestCount: 1,
        items: [{ menuItemId, quantity: 1 }],
      })
      .expect(201);

    const orderData = (
      orderRes.body as {
        data: {
          id: string;
          subtotal: string;
          taxAmount: string;
          totalAmount: string;
          taxLines: Array<{ taxLabel: string; taxAmount: string }>;
        };
      }
    ).data;
    expect(orderData.subtotal).toBe('200.00');
    expect(orderData.taxAmount).toBe('36.00');
    expect(orderData.totalAmount).toBe('236.00');
    expect(orderData.taxLines).toHaveLength(2);

    // 3. Lower discount limit to 5.00% -> Cashier applying 10% without override fails with 403; 5% succeeds
    await request(app.getHttpServer() as App)
      .patch(`/api/v1/outlets/${newOutletId}/settings/pos`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ discountLimit: '5.00' })
      .expect(200);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/orders/${orderData.id}/discounts`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        discountType: DiscountType.PERCENTAGE,
        value: '10.00',
        label: 'Exceeds limit',
      })
      .expect(403);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/orders/${orderData.id}/discounts`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        discountType: DiscountType.PERCENTAGE,
        value: '5.00',
        label: 'Allowed 5% discount',
      })
      .expect(201);

    // 4. Register device & send heartbeat -> online
    const devRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${newOutletId}/devices`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        deviceType: DeviceType.POS_TERMINAL,
        deviceName: 'Billing POS 1',
        deviceCode: 'POS-01',
        ipAddress: '192.168.1.25',
      })
      .expect(201);

    const deviceId = (devRes.body as { data: { id: string; isOnline: boolean } }).data.id;
    expect((devRes.body as { data: { isOnline: boolean } }).data.isOnline).toBe(false);

    const hbRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/devices/${deviceId}/heartbeat`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect((hbRes.body as { data: { isOnline: boolean } }).data.isOnline).toBe(true);

    // 5. Integration connector with encrypted credentials -> health check -> inbound webhook -> logs
    const connRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/integrations`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        outletId: newOutletId,
        connectorType: ConnectorType.AGGREGATOR,
        platform: 'SWIGGY',
        config: { apiKey: 'swiggy-live-token-8899', webhookSecret: 'whsec-test-42' },
      })
      .expect(201);

    expect(JSON.stringify(connRes.body)).not.toContain('swiggy-live-token-8899');
    const connectorData = (
      connRes.body as {
        data: { id: string; maskedConfig: { apiKey: string } };
      }
    ).data;
    expect(connectorData.maskedConfig.apiKey).toBe('****8899');

    const healthRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/integrations/${connectorData.id}/test`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect((healthRes.body as { data: { lastHealthStatus: string } }).data.lastHealthStatus).toBe(
      'HEALTHY',
    );

    const whRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/integrations/${connectorData.id}/webhook`)
      .set('x-webhook-secret', 'whsec-test-42')
      .send({
        eventType: 'order.placed',
        payload: { aggregatorOrderId: 'SWG-1001', total: 450 },
      })
      .expect(200);
    expect(
      (whRes.body as { data: { received: boolean; status: WebhookLogStatus } }).data.received,
    ).toBe(true);

    const logsRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/integrations/${connectorData.id}/webhook-logs`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const logs = (logsRes.body as { data: { items: Array<{ eventType: string }> } }).data.items;
    expect(logs.length).toBeGreaterThanOrEqual(2);
  });
});
