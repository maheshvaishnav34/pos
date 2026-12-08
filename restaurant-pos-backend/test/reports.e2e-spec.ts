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
  DiscountType,
  KotStatus,
  MenuItemType,
  MenuRecordStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReportExportFormat,
  ReportExportStatus,
  RoleScope,
  TaxMode,
  UserStatus,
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

class InMemoryReportsPrisma {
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
    timezone: string | null;
    status: OutletStatus;
    isActive: boolean;
  }> = [];
  outletSettings: Array<{
    outletId: string;
    timezone: string;
    operationalStatus: OutletOperationalStatus;
    preferences: Prisma.JsonValue | null;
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
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scope: RoleScope;
    hierarchyLevel: number;
    isSystem: boolean;
    isActive: boolean;
  }> = [];
  permissions: Array<{
    id: string;
    code: string;
    name: string;
    module: string;
    isSystem: boolean;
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
  userOutletAccess: Array<{ userId: string; outletId: string; isActive: boolean }> = [];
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
  kots: Array<{
    id: string;
    orderId: string;
    outletId: string;
    kotNumber: string;
    status: KotStatus;
    stationCode: string | null;
    sentAt: Date | null;
    acceptedAt: Date | null;
    preparedAt: Date | null;
    readyAt: Date | null;
    bumpedAt: Date | null;
    rejectedAt: Date | null;
    rejectReason: string | null;
    refiredFromKotId: string | null;
    createdById: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  payments: Array<{
    id: string;
    outletId: string;
    orderId: string;
    invoiceId: string | null;
    shiftId: string | null;
    paymentMethod: PaymentMethod;
    status: PaymentStatus;
    amount: Prisma.Decimal;
    refundedAmount: Prisma.Decimal;
    referenceNumber: string | null;
    gatewayTransactionId: string | null;
    gatewayResponse: Prisma.JsonValue | null;
    notes: string | null;
    processedById: string | null;
    processedAt: Date;
    voidedAt: Date | null;
    voidReason: string | null;
    voidedById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  businessDates: Array<{
    id: string;
    outletId: string;
    businessDate: Date;
    status: BusinessDateStatus;
    openedById: string | null;
    closedById: string | null;
    closedAt: Date | null;
    lockedById: string | null;
    lockedAt: Date | null;
    cashVariance: Prisma.Decimal | null;
    closingSummary: Prisma.JsonValue | null;
    reopenedById: string | null;
    reopenedAt: Date | null;
    reopenReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  reportExports: Array<{
    id: string;
    outletId: string;
    reportType: string;
    format: ReportExportFormat;
    parameters: Prisma.JsonValue;
    status: ReportExportStatus;
    fileUrl: string | null;
    content: string | null;
    errorMessage: string | null;
    requestedById: string | null;
    generatedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  private hydrateUser(u: (typeof this.users)[number]) {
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
      kots: this.kots.filter((k) => k.orderId === o.id),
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
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.businesses.find((b) => b.id === where.id) ?? null),
      },
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const o = this.outlets.find((x) => x.id === where.id);
          if (!o) return Promise.resolve(null);
          return Promise.resolve({
            ...o,
            settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
          });
        },
        findMany: () =>
          Promise.resolve(
            this.outlets.map((o) => ({
              ...o,
              settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
            })),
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
        findMany: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.menuItems.filter((m) => !where?.businessId || m.businessId === where.businessId),
          ),
      },
      outletMenuItem: { findUnique: () => Promise.resolve(null) },
      menuAvailability: { findFirst: () => Promise.resolve(null) },
      menuPrice: { findMany: () => Promise.resolve([]) },
      menuChannelItem: { findUnique: () => Promise.resolve(null) },
      menuSchedule: { findMany: () => Promise.resolve([]) },
      outletOrderSequence: {
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletId: string };
          create: { outletId: string; lastOrderSeq: number; lastKotSeq: number };
          update: { lastOrderSeq?: { increment: number }; lastKotSeq?: { increment: number } };
        }) => {
          let seq = this.outletOrderSequences.find((s) => s.outletId === where.outletId);
          if (!seq) {
            seq = {
              outletId: where.outletId,
              lastOrderSeq: create.lastOrderSeq,
              lastKotSeq: create.lastKotSeq,
            };
            this.outletOrderSequences.push(seq);
          } else {
            if (update.lastOrderSeq?.increment) seq.lastOrderSeq += update.lastOrderSeq.increment;
            if (update.lastKotSeq?.increment) seq.lastKotSeq += update.lastKotSeq.increment;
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
            guestName: (data.guestName as string | null) ?? null,
            guestPhone: (data.guestPhone as string | null) ?? null,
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
        findMany: ({
          where,
        }: {
          where?: {
            outletId?: string;
            status?: OrderStatus;
            createdAt?: { gte?: Date; lte?: Date };
          };
        } = {}) =>
          Promise.resolve(
            this.orders
              .filter((o) => {
                if (where?.outletId && o.outletId !== where.outletId) return false;
                if (where?.status && o.status !== where.status) return false;
                if (where?.createdAt?.gte && o.createdAt < where.createdAt.gte) return false;
                if (where?.createdAt?.lte && o.createdAt > where.createdAt.lte) return false;
                return true;
              })
              .map((o) => this.hydrateOrder(o)),
          ),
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
      cashierShift: {
        count: () => Promise.resolve(0),
        findFirst: () => Promise.resolve(null),
        findMany: () => Promise.resolve([]),
      },
      invoice: { findFirst: () => Promise.resolve(null) },
      payment: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const p = {
            id: randomUUID(),
            outletId: String(data.outletId),
            orderId: String(data.orderId),
            invoiceId: null,
            shiftId: null,
            paymentMethod: data.paymentMethod as PaymentMethod,
            status: data.status as PaymentStatus,
            amount: new Prisma.Decimal(data.amount as string | Prisma.Decimal),
            refundedAmount: new Prisma.Decimal('0'),
            referenceNumber: null,
            gatewayTransactionId: null,
            gatewayResponse: null,
            notes: null,
            processedById: (data.processedById as string | null) ?? null,
            processedAt: now,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            createdAt: now,
            updatedAt: now,
          };
          this.payments.push(p);
          return Promise.resolve(p);
        },
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.payments.filter((p) => !where?.outletId || p.outletId === where.outletId),
          ),
      },
      refund: { findMany: () => Promise.resolve([]) },
      recipeIngredient: { findMany: () => Promise.resolve([]) },
      stockBalance: { findMany: () => Promise.resolve([]) },
      stockAlert: { findMany: () => Promise.resolve([]) },
      businessDate: {
        findUnique: ({
          where,
        }: {
          where: { outletId_businessDate: { outletId: string; businessDate: Date } };
        }) =>
          Promise.resolve(
            this.businessDates.find(
              (bd) =>
                bd.outletId === where.outletId_businessDate.outletId &&
                bd.businessDate.toISOString().slice(0, 10) ===
                  where.outletId_businessDate.businessDate.toISOString().slice(0, 10),
            ) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            outletId: String(data.outletId),
            businessDate: data.businessDate as Date,
            status: (data.status as BusinessDateStatus) ?? BusinessDateStatus.OPEN,
            openedById: (data.openedById as string | null) ?? null,
            closedById: (data.closedById as string | null) ?? null,
            closedAt: (data.closedAt as Date | null) ?? null,
            lockedById: (data.lockedById as string | null) ?? null,
            lockedAt: (data.lockedAt as Date | null) ?? null,
            cashVariance: (data.cashVariance as Prisma.Decimal | null) ?? null,
            closingSummary: (data.closingSummary as Prisma.JsonValue | null) ?? null,
            reopenedById: (data.reopenedById as string | null) ?? null,
            reopenedAt: (data.reopenedAt as Date | null) ?? null,
            reopenReason: (data.reopenReason as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.businessDates.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.businessDates.find((bd) => bd.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.businessDates.filter((bd) => !where?.outletId || bd.outletId === where.outletId),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.businessDates.filter((bd) => !where?.outletId || bd.outletId === where.outletId)
              .length,
          ),
      },
      reportExport: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            outletId: String(data.outletId),
            reportType: String(data.reportType),
            format: (data.format as ReportExportFormat) ?? ReportExportFormat.CSV,
            parameters: (data.parameters as Prisma.JsonValue) ?? {},
            status: (data.status as ReportExportStatus) ?? ReportExportStatus.PENDING,
            fileUrl: null,
            content: null,
            errorMessage: null,
            requestedById: (data.requestedById as string | null) ?? null,
            generatedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.reportExports.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.reportExports.find((e) => e.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.reportExports.find((e) => e.id === where.id) ?? null),
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.reportExports.filter((e) => !where?.outletId || e.outletId === where.outletId),
          ),
      },
    };

    return prismaObj as unknown as PrismaService;
  }
}

describe('Reports, Analytics & Day-End Close (e2e)', () => {
  let app: INestApplication;
  let store: InMemoryReportsPrisma;
  let adminToken: string;
  let managerToken: string;

  const businessId = randomUUID();
  const outletId = randomUUID();
  const adminId = randomUUID();
  const managerId = randomUUID();
  const categoryId = randomUUID();
  const menuItemId = randomUUID();

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'Password123!' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryReportsPrisma();

    const roleIdByCode = new Map<string, string>();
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
      name: 'Reports Test Biz',
      code: 'REP-BIZ',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({ businessId, defaultCurrency: 'INR', timezone: 'UTC' });

    store.outlets.push({
      id: outletId,
      businessId,
      name: 'Reports Outlet 1',
      code: 'REP-OUT-1',
      timezone: 'UTC',
      status: OutletStatus.ACTIVE,
      isActive: true,
    });
    store.outletSettings.push({
      outletId,
      timezone: 'UTC',
      operationalStatus: OutletOperationalStatus.OPEN,
      preferences: null,
    });

    const pwdHash = await hashPassword('Password123!');
    store.users.push(
      {
        id: adminId,
        name: 'Reports Admin',
        email: 'repadmin@test.com',
        username: 'repadmin',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: managerId,
        name: 'Reports Manager',
        email: 'repmgr@test.com',
        username: 'repmgr',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );
    store.businessUsers.push(
      { userId: adminId, businessId, isOwner: true, isActive: true },
      { userId: managerId, businessId, isOwner: false, isActive: true },
    );
    store.userOutletAccess.push(
      { userId: adminId, outletId, isActive: true },
      { userId: managerId, outletId, isActive: true },
    );
    store.userRoles.push(
      {
        userId: adminId,
        roleId: roleIdByCode.get('ADMIN')!,
        businessId,
        outletId: null,
      },
      {
        userId: managerId,
        roleId: roleIdByCode.get('MANAGER')!,
        businessId,
        outletId,
      },
    );

    store.menuCategories.push({ id: categoryId, businessId, name: 'Starters' });
    store.menuItems.push({
      id: menuItemId,
      businessId,
      categoryId,
      name: 'Masala Dosa',
      sku: 'DOSA-1',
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
    adminToken = await loginAs('repadmin', '10.92.0.1');
    managerToken = await loginAs('repmgr', '10.92.0.2');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('aggregates completed order sales/payments/finance reports, exports CSV, and enforces day-end close -> lock -> reopen guard', async () => {
    // 1. Place and settle two orders (200.00 each + 5% tax = 210.00 each -> total 420.00)
    for (let i = 0; i < 2; i++) {
      const orderRes = await request(app.getHttpServer() as App)
        .post(`/api/v1/outlets/${outletId}/orders`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          orderType: OrderType.TAKEAWAY,
          guestCount: 2,
          items: [{ menuItemId, quantity: 1 }],
        })
        .expect(201);
      const orderId = (orderRes.body as { data: { id: string } }).data.id;
      const totalAmount = (orderRes.body as { data: { totalAmount: string } }).data.totalAmount;

      await request(app.getHttpServer() as App)
        .patch(`/api/v1/outlets/${outletId}/orders/${orderId}/confirm`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(app.getHttpServer() as App)
        .post(`/api/v1/orders/${orderId}/payments`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ paymentMethod: PaymentMethod.UPI, amount: totalAmount })
        .expect(201);
    }

    const todayStr = new Date().toISOString().slice(0, 10);

    // 2. Reject invalid date range (from > to)
    await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/reports/sales/summary?from=2027-01-10&to=2027-01-01`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // 3. Verify sales summary, payment breakdown, menu top-items, finance summary
    const salesSummaryRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/reports/sales/summary?from=${todayStr}&to=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const salesSummary = (
      salesSummaryRes.body as {
        data: {
          completedOrdersCount: number;
          grossSubtotal: string;
          totalTax: string;
          netSales: string;
        };
      }
    ).data;
    expect(salesSummary.completedOrdersCount).toBe(2);
    expect(salesSummary.grossSubtotal).toBe('400.00');
    expect(salesSummary.totalTax).toBe('20.00');
    expect(salesSummary.netSales).toBe('420.00');

    const payByMethodRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/reports/payments/by-method?from=${todayStr}&to=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (
        payByMethodRes.body as {
          data: { methods: Array<{ paymentMethod: string; netAmount: string }> };
        }
      ).data.methods[0].netAmount,
    ).toBe('420.00');

    const topItemsRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/reports/menu/top-items?from=${todayStr}&to=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (topItemsRes.body as { data: { items: Array<{ quantitySold: number }> } }).data.items[0]
        .quantitySold,
    ).toBe(2);

    const financeRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/reports/finance/summary?from=${todayStr}&to=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((financeRes.body as { data: { netRevenue: string } }).data.netRevenue).toBe('420.00');

    // 4. Async report export
    const exportReqRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/reports/export`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        reportType: 'SALES_SUMMARY',
        parameters: { from: todayStr, to: todayStr },
        format: ReportExportFormat.CSV,
      })
      .expect(201);
    const exportId = (exportReqRes.body as { data: { id: string } }).data.id;

    await new Promise((resolve) => setTimeout(resolve, 50));

    const exportGetRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/reports/exports/${exportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((exportGetRes.body as { data: { status: string; content: string } }).data.status).toBe(
      ReportExportStatus.COMPLETED,
    );
    expect((exportGetRes.body as { data: { content: string } }).data.content).toContain('netSales');

    // 5. Day-end close -> lock -> block order (409) -> reopen permission guard (403 for manager) -> reopen as admin (200) -> order allowed again
    const closeRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/day-end/close`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ businessDate: todayStr, notes: 'Shift closed cleanly' })
      .expect(200);
    expect((closeRes.body as { data: { status: string } }).data.status).toBe(
      BusinessDateStatus.CLOSED,
    );

    const lockRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/day-end/lock`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ businessDate: todayStr })
      .expect(200);
    expect((lockRes.body as { data: { status: string } }).data.status).toBe(
      BusinessDateStatus.LOCKED,
    );

    // Locked day blocks new orders with 409 Conflict
    await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/orders`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderType: OrderType.TAKEAWAY, items: [{ menuItemId, quantity: 1 }] })
      .expect(409);

    // Manager lacks day_end.reopen permission -> 403 Forbidden
    await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/day-end/reopen`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ businessDate: todayStr, reason: 'Manager attempt' })
      .expect(403);

    // Admin has day_end.reopen permission -> 200 OK, status OPEN
    const reopenRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/day-end/reopen`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ businessDate: todayStr, reason: 'Late catering entry' })
      .expect(200);
    expect((reopenRes.body as { data: { status: string } }).data.status).toBe(
      BusinessDateStatus.OPEN,
    );

    await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/orders`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderType: OrderType.TAKEAWAY, items: [{ menuItemId, quantity: 1 }] })
      .expect(201);
  });
});
