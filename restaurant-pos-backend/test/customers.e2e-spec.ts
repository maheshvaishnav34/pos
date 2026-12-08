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
  BusinessStatus,
  ConsentChannel,
  CouponType,
  CustomerStatus,
  DiscountType,
  FeedbackRating,
  FeedbackStatus,
  KotStatus,
  LoyaltyTxType,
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

class InMemoryCrmPrisma {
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

  customers: Array<{
    id: string;
    businessId: string;
    name: string;
    phone: string;
    email: string | null;
    dateOfBirth: Date | null;
    anniversary: Date | null;
    status: CustomerStatus;
    loyaltyPoints: Prisma.Decimal;
    loyaltyTier: string | null;
    totalVisits: number;
    totalSpend: Prisma.Decimal;
    lastVisitAt: Date | null;
    firstVisitAt: Date | null;
    referredById: string | null;
    referralCode: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  customerConsents: Array<{
    id: string;
    customerId: string;
    channel: ConsentChannel;
    isGranted: boolean;
    grantedAt: Date | null;
    revokedAt: Date | null;
    consentSource: string | null;
    ipAddress: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  loyaltyTiers: Array<{
    id: string;
    businessId: string;
    name: string;
    minimumPoints: Prisma.Decimal;
    multiplier: Prisma.Decimal;
    benefits: Prisma.JsonValue | null;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  loyaltyTransactions: Array<{
    id: string;
    customerId: string;
    outletId: string;
    txType: LoyaltyTxType;
    points: Prisma.Decimal;
    orderId: string | null;
    referenceType: string | null;
    referenceId: string | null;
    notes: string | null;
    expiresAt: Date | null;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  coupons: Array<{
    id: string;
    businessId: string;
    code: string;
    name: string;
    description: string | null;
    couponType: CouponType;
    discountValue: Prisma.Decimal;
    minimumOrderAmount: Prisma.Decimal | null;
    maximumDiscountAmount: Prisma.Decimal | null;
    applicableItemIds: string[];
    usageLimit: number | null;
    perCustomerLimit: number;
    usageCount: number;
    isActive: boolean;
    validFrom: Date;
    validTo: Date;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  couponUsages: Array<{
    id: string;
    couponId: string;
    customerId: string | null;
    orderId: string;
    discountAmount: Prisma.Decimal;
    redeemedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  customerFeedbacks: Array<{
    id: string;
    businessId: string;
    outletId: string;
    customerId: string | null;
    orderId: string | null;
    rating: FeedbackRating;
    comment: string | null;
    status: FeedbackStatus;
    source: string;
    respondedById: string | null;
    responseNotes: string | null;
    resolvedAt: Date | null;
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

  private hydrateCustomer(c: (typeof this.customers)[number]) {
    return {
      ...c,
      consents: this.customerConsents.filter((con) => con.customerId === c.id),
    };
  }

  asPrismaService(): PrismaService {
    const prismaObj = {
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(prismaObj),
      auditLog: {
        create: ({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({ id: randomUUID(), createdAt: new Date(), ...data }),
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
            userAgent: (data.userAgent as string | null) ?? null,
            ipAddress: (data.ipAddress as string | null) ?? null,
            createdAt: new Date(),
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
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
            tableId: (data.tableId as string | null) ?? null,
            sectionId: (data.sectionId as string | null) ?? null,
            customerId: (data.customerId as string | null) ?? null,
            channelId: (data.channelId as string | null) ?? null,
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
          where?: { customerId?: string; businessId?: string };
        } = {}) =>
          Promise.resolve(
            this.orders
              .filter(
                (o) =>
                  (!where?.customerId || o.customerId === where.customerId) &&
                  (!where?.businessId || o.businessId === where.businessId),
              )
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
            variantId: (data.variantId as string | null) ?? null,
            categoryId: (data.categoryId as string | null) ?? null,
            name: String(data.name),
            variantName: (data.variantName as string | null) ?? null,
            sku: (data.sku as string | null) ?? null,
            taxClassCode: (data.taxClassCode as string | null) ?? null,
            quantity: Number(data.quantity),
            unitPrice: new Prisma.Decimal(data.unitPrice as string | Prisma.Decimal),
            taxRate: new Prisma.Decimal((data.taxRate as string | Prisma.Decimal) ?? '0'),
            discountAmount: new Prisma.Decimal('0'),
            lineTotal: new Prisma.Decimal(data.lineTotal as string | Prisma.Decimal),
            status: (data.status as OrderItemStatus) ?? OrderItemStatus.PENDING,
            kotId: null,
            notes: null,
            sortOrder: Number(data.sortOrder ?? 0),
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
          const d = {
            id: randomUUID(),
            orderId: String(data.orderId),
            discountType: data.discountType as DiscountType,
            label: String(data.label),
            code: (data.code as string | null) ?? null,
            targetItemId: (data.targetItemId as string | null) ?? null,
            percentage: data.percentage
              ? new Prisma.Decimal(data.percentage as string | Prisma.Decimal)
              : null,
            discountAmount: new Prisma.Decimal(data.discountAmount as string | Prisma.Decimal),
            approvedById: (data.approvedById as string | null) ?? null,
            approvalReason: (data.approvalReason as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.orderDiscounts.push(d);
          return Promise.resolve(d);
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
      cashierShift: { findFirst: () => Promise.resolve(null) },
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
      },
      customer: {
        findFirst: ({
          where,
        }: {
          where?: {
            id?: string | { not?: string };
            businessId?: string;
            phone?: string;
            referralCode?: string;
            status?: CustomerStatus;
          };
        } = {}) => {
          const found = this.customers.find((c) => {
            if (typeof where?.id === 'string' && c.id !== where.id) return false;
            if (typeof where?.id === 'object' && where.id?.not && c.id === where.id.not)
              return false;
            if (where?.businessId && c.businessId !== where.businessId) return false;
            if (where?.phone && c.phone !== where.phone) return false;
            if (where?.referralCode && c.referralCode !== where.referralCode) return false;
            if (where?.status && c.status !== where.status) return false;
            return true;
          });
          return Promise.resolve(found ? this.hydrateCustomer(found) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const found = this.customers.find((c) => c.id === where.id);
          return Promise.resolve(found ? this.hydrateCustomer(found) : null);
        },
        findMany: ({
          where,
        }: {
          where?: { businessId?: string; status?: CustomerStatus | { not?: CustomerStatus } };
        } = {}) => {
          const list = this.customers.filter((c) => {
            if (where?.businessId && c.businessId !== where.businessId) return false;
            if (typeof where?.status === 'string' && c.status !== where.status) return false;
            if (
              typeof where?.status === 'object' &&
              where.status?.not &&
              c.status === where.status.not
            )
              return false;
            return true;
          });
          return Promise.resolve(list.map((c) => this.hydrateCustomer(c)));
        },
        count: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.customers.filter((c) => !where?.businessId || c.businessId === where.businessId)
              .length,
          ),
        create: ({
          data,
        }: {
          data: Record<string, unknown> & {
            consents?: { create?: Array<Record<string, unknown>> };
          };
        }) => {
          const now = new Date();
          const customerId = randomUUID();
          const customer = {
            id: customerId,
            businessId: String(data.businessId),
            name: String(data.name),
            phone: String(data.phone),
            email: (data.email as string | null) ?? null,
            dateOfBirth: (data.dateOfBirth as Date | null) ?? null,
            anniversary: (data.anniversary as Date | null) ?? null,
            status: (data.status as CustomerStatus) ?? CustomerStatus.ACTIVE,
            loyaltyPoints: new Prisma.Decimal(
              (data.loyaltyPoints as string | Prisma.Decimal) ?? '0.00',
            ),
            loyaltyTier: (data.loyaltyTier as string | null) ?? null,
            totalVisits: Number(data.totalVisits ?? 0),
            totalSpend: new Prisma.Decimal((data.totalSpend as string | Prisma.Decimal) ?? '0.00'),
            lastVisitAt: null,
            firstVisitAt: null,
            referredById: (data.referredById as string | null) ?? null,
            referralCode: String(data.referralCode),
            notes: (data.notes as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.customers.push(customer);

          const nestedConsents = data.consents?.create ?? [];
          for (const con of nestedConsents) {
            this.customerConsents.push({
              id: randomUUID(),
              customerId,
              channel: con.channel as ConsentChannel,
              isGranted: Boolean(con.isGranted),
              grantedAt: (con.grantedAt as Date | null) ?? null,
              revokedAt: (con.revokedAt as Date | null) ?? null,
              consentSource: (con.consentSource as string | null) ?? null,
              ipAddress: (con.ipAddress as string | null) ?? null,
              createdAt: now,
              updatedAt: now,
            });
          }

          return Promise.resolve(this.hydrateCustomer(customer));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const c = this.customers.find((x) => x.id === where.id)!;
          if (
            typeof data.totalVisits === 'object' &&
            data.totalVisits !== null &&
            'increment' in data.totalVisits
          ) {
            const inc = (data.totalVisits as { increment: number }).increment;
            c.totalVisits += inc;
            const { totalVisits: _, ...rest } = data;
            Object.assign(c, rest, { updatedAt: new Date() });
          } else {
            Object.assign(c, data, { updatedAt: new Date() });
          }
          return Promise.resolve(this.hydrateCustomer(c));
        },
      },
      customerConsent: {
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { customerId_channel: { customerId: string; channel: ConsentChannel } };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const now = new Date();
          const existing = this.customerConsents.find(
            (c) =>
              c.customerId === where.customerId_channel.customerId &&
              c.channel === where.customerId_channel.channel,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: now });
            return Promise.resolve(existing);
          }
          const row = {
            id: randomUUID(),
            customerId: String(create.customerId),
            channel: create.channel as ConsentChannel,
            isGranted: Boolean(create.isGranted),
            grantedAt: (create.grantedAt as Date | null) ?? null,
            revokedAt: (create.revokedAt as Date | null) ?? null,
            consentSource: (create.consentSource as string | null) ?? null,
            ipAddress: (create.ipAddress as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.customerConsents.push(row);
          return Promise.resolve(row);
        },
      },
      loyaltyTier: {
        findFirst: ({ where }: { where?: { businessId?: string; name?: string } } = {}) => {
          const list = this.loyaltyTiers.filter(
            (t) =>
              (!where?.businessId || t.businessId === where.businessId) &&
              (!where?.name || t.name === where.name),
          );
          list.sort(
            (a, b) =>
              Number(b.isDefault) - Number(a.isDefault) ||
              a.minimumPoints.comparedTo(b.minimumPoints),
          );
          return Promise.resolve(list[0] ?? null);
        },
        findMany: ({
          where,
          orderBy,
        }: {
          where?: { businessId?: string };
          orderBy?: { minimumPoints?: 'asc' | 'desc' };
        } = {}) => {
          const list = this.loyaltyTiers.filter(
            (t) => !where?.businessId || t.businessId === where.businessId,
          );
          list.sort((a, b) =>
            orderBy?.minimumPoints === 'desc'
              ? b.minimumPoints.comparedTo(a.minimumPoints)
              : a.minimumPoints.comparedTo(b.minimumPoints),
          );
          return Promise.resolve(list);
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            businessId: String(data.businessId),
            name: String(data.name),
            minimumPoints: new Prisma.Decimal(data.minimumPoints as string | Prisma.Decimal),
            multiplier: new Prisma.Decimal((data.multiplier as string | Prisma.Decimal) ?? '1.00'),
            benefits: (data.benefits as Prisma.JsonValue | null) ?? null,
            isDefault: Boolean(data.isDefault),
            createdAt: now,
            updatedAt: now,
          };
          this.loyaltyTiers.push(row);
          return Promise.resolve(row);
        },
      },
      loyaltyTransaction: {
        findFirst: ({ where }: { where?: { orderId?: string; txType?: LoyaltyTxType } } = {}) =>
          Promise.resolve(
            this.loyaltyTransactions.find(
              (t) =>
                (!where?.orderId || t.orderId === where.orderId) &&
                (!where?.txType || t.txType === where.txType),
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { customerId?: string } } = {}) =>
          Promise.resolve(
            this.loyaltyTransactions
              .filter((t) => !where?.customerId || t.customerId === where.customerId)
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
          ),
        count: ({ where }: { where?: { customerId?: string } } = {}) =>
          Promise.resolve(
            this.loyaltyTransactions.filter(
              (t) => !where?.customerId || t.customerId === where.customerId,
            ).length,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            customerId: String(data.customerId),
            outletId: String(data.outletId),
            txType: data.txType as LoyaltyTxType,
            points: new Prisma.Decimal(data.points as string | Prisma.Decimal),
            orderId: (data.orderId as string | null) ?? null,
            referenceType: (data.referenceType as string | null) ?? null,
            referenceId: (data.referenceId as string | null) ?? null,
            notes: (data.notes as string | null) ?? null,
            expiresAt: (data.expiresAt as Date | null) ?? null,
            createdById: (data.createdById as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.loyaltyTransactions.push(row);
          return Promise.resolve(row);
        },
      },
      coupon: {
        findFirst: ({
          where,
        }: {
          where?: { id?: string; businessId?: string; code?: string };
        } = {}) =>
          Promise.resolve(
            this.coupons.find(
              (c) =>
                (!where?.id || c.id === where.id) &&
                (!where?.businessId || c.businessId === where.businessId) &&
                (!where?.code || c.code === where.code),
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { businessId?: string; isActive?: boolean } } = {}) =>
          Promise.resolve(
            this.coupons.filter(
              (c) =>
                (!where?.businessId || c.businessId === where.businessId) &&
                (where?.isActive === undefined || c.isActive === where.isActive),
            ),
          ),
        count: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.coupons.filter((c) => !where?.businessId || c.businessId === where.businessId)
              .length,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            businessId: String(data.businessId),
            code: String(data.code),
            name: String(data.name),
            description: (data.description as string | null) ?? null,
            couponType: data.couponType as CouponType,
            discountValue: new Prisma.Decimal(data.discountValue as string | Prisma.Decimal),
            minimumOrderAmount: data.minimumOrderAmount
              ? new Prisma.Decimal(data.minimumOrderAmount as string | Prisma.Decimal)
              : null,
            maximumDiscountAmount: data.maximumDiscountAmount
              ? new Prisma.Decimal(data.maximumDiscountAmount as string | Prisma.Decimal)
              : null,
            applicableItemIds: (data.applicableItemIds as string[]) ?? [],
            usageLimit: (data.usageLimit as number | null) ?? null,
            perCustomerLimit: Number(data.perCustomerLimit ?? 1),
            usageCount: 0,
            isActive: Boolean(data.isActive ?? true),
            validFrom: data.validFrom as Date,
            validTo: data.validTo as Date,
            createdById: (data.createdById as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.coupons.push(row);
          return Promise.resolve(row);
        },
        update: ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown> & { usageCount?: { increment: number } };
        }) => {
          const c = this.coupons.find((x) => x.id === where.id)!;
          if (
            data.usageCount &&
            typeof data.usageCount === 'object' &&
            'increment' in data.usageCount
          ) {
            c.usageCount += data.usageCount.increment;
          } else {
            Object.assign(c, data, { updatedAt: new Date() });
          }
          c.updatedAt = new Date();
          return Promise.resolve(c);
        },
      },
      couponUsage: {
        count: ({ where }: { where?: { couponId?: string; customerId?: string } } = {}) =>
          Promise.resolve(
            this.couponUsages.filter(
              (u) =>
                (!where?.couponId || u.couponId === where.couponId) &&
                (!where?.customerId || u.customerId === where.customerId),
            ).length,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            couponId: String(data.couponId),
            customerId: (data.customerId as string | null) ?? null,
            orderId: String(data.orderId),
            discountAmount: new Prisma.Decimal(data.discountAmount as string | Prisma.Decimal),
            redeemedAt: now,
            createdAt: now,
            updatedAt: now,
          };
          this.couponUsages.push(row);
          return Promise.resolve(row);
        },
      },
      customerFeedback: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            businessId: String(data.businessId),
            outletId: String(data.outletId),
            customerId: (data.customerId as string | null) ?? null,
            orderId: (data.orderId as string | null) ?? null,
            rating: data.rating as FeedbackRating,
            comment: (data.comment as string | null) ?? null,
            status: (data.status as FeedbackStatus) ?? FeedbackStatus.OPEN,
            source: typeof data.source === 'string' ? data.source : 'MANUAL',
            respondedById: null,
            responseNotes: null,
            resolvedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.customerFeedbacks.push(row);
          return Promise.resolve(row);
        },
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.customerFeedbacks.find((f) => f.id === where.id) ?? null),
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.customerFeedbacks
              .filter((f) => !where?.outletId || f.outletId === where.outletId)
              .map((f) => ({
                ...f,
                customer: this.customers.find((c) => c.id === f.customerId) ?? null,
              })),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.customerFeedbacks.filter((f) => !where?.outletId || f.outletId === where.outletId)
              .length,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const f = this.customerFeedbacks.find((x) => x.id === where.id)!;
          Object.assign(f, data, { updatedAt: new Date() });
          return Promise.resolve(f);
        },
      },
    };

    return prismaObj as unknown as PrismaService;
  }
}

describe('CRM, Loyalty, Coupons & Feedback (e2e)', () => {
  let app: INestApplication;
  let store: InMemoryCrmPrisma;
  let adminToken: string;

  const businessId = randomUUID();
  const outletId = randomUUID();
  const userId = randomUUID();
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
    store = new InMemoryCrmPrisma();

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
      name: 'CRM Hospitality Pvt Ltd',
      code: 'CRM-BIZ',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({ businessId, defaultCurrency: 'INR', timezone: 'Asia/Kolkata' });

    store.outlets.push({
      id: outletId,
      businessId,
      name: 'CRM Flagship Outlet',
      code: 'CRM-OUT-1',
      timezone: 'Asia/Kolkata',
      status: OutletStatus.ACTIVE,
      isActive: true,
    });
    store.outletSettings.push({
      outletId,
      timezone: 'Asia/Kolkata',
      operationalStatus: OutletOperationalStatus.OPEN,
      preferences: { loyaltyEarnRate: '0.10' },
    });

    const pwdHash = await hashPassword('Password123!');
    store.users.push({
      id: userId,
      name: 'CRM Admin',
      email: 'crmadmin@test.com',
      username: 'crmadmin',
      phone: null,
      passwordHash: pwdHash,
      status: UserStatus.ACTIVE,
      lastLoginAt: null,
      passwordChangedAt: null,
    });
    store.businessUsers.push({ userId, businessId, isOwner: true, isActive: true });
    store.userOutletAccess.push({ userId, outletId, isActive: true });
    store.userRoles.push({
      userId,
      roleId: roleIdByCode.get('ADMIN')!,
      businessId,
      outletId: null,
    });

    store.menuItems.push({
      id: menuItemId,
      businessId,
      categoryId: randomUUID(),
      name: 'Paneer Tikka',
      sku: 'PAN-01',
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
    adminToken = await loginAs('crmadmin', '10.91.0.1');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('registers customer, earns loyalty on order completion, validates/applies coupon, redeems loyalty points, handles feedback & GDPR export', async () => {
    // 1. Configure Loyalty Tiers: SILVER (default 0) & GOLD (15 points, 1.5x)
    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/loyalty/tiers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'SILVER', minimumPoints: '0.00', multiplier: '1.00', isDefault: true })
      .expect(201);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/loyalty/tiers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'GOLD', minimumPoints: '15.00', multiplier: '1.50' })
      .expect(201);

    // 2. Register primary customer + opted-out customer + verify phone deduplication 409
    const custRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/customers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Aarav Mehta',
        phone: '+919876543210',
        email: 'aarav@test.com',
        consents: [{ channel: ConsentChannel.SMS, isGranted: true, consentSource: 'POS' }],
      })
      .expect(201);
    const customerId = (custRes.body as { data: { id: string } }).data.id;
    expect(
      (custRes.body as { data: { channelConsents: Record<string, boolean>; loyaltyTier: string } })
        .data.channelConsents.MARKETING,
    ).toBe(false);
    expect((custRes.body as { data: { loyaltyTier: string } }).data.loyaltyTier).toBe('SILVER');

    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/customers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dup Phone', phone: '+919876543210' })
      .expect(409);

    const suppressedRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/customers`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Opted Out Guest',
        phone: '+919800000001',
        consents: [{ channel: ConsentChannel.MARKETING, isGranted: false }],
      })
      .expect(201);
    const suppressedId = (suppressedRes.body as { data: { id: string } }).data.id;

    // 3. Place Order 1 (200.00 + 5% tax = 210.00) linked to customer -> pay -> completes order -> earns 21.00 points (GOLD tier!)
    const order1Res = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/orders`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        customerId,
        items: [{ menuItemId, quantity: 1 }],
      })
      .expect(201);
    const order1Id = (order1Res.body as { data: { id: string } }).data.id;
    const order1Total = (order1Res.body as { data: { totalAmount: string } }).data.totalAmount;

    await request(app.getHttpServer() as App)
      .patch(`/api/v1/outlets/${outletId}/orders/${order1Id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/orders/${order1Id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentMethod: PaymentMethod.CASH, amount: order1Total })
      .expect(201);

    const loyaltyAfterOrder1 = await request(app.getHttpServer() as App)
      .get(`/api/v1/customers/${customerId}/loyalty`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const loyaltyData1 = (
      loyaltyAfterOrder1.body as {
        data: {
          loyaltyPoints: string;
          loyaltyTier: string;
          transactions: { items: Array<{ txType: string; points: string }> };
        };
      }
    ).data;
    expect(Number(loyaltyData1.loyaltyPoints)).toBeGreaterThanOrEqual(20);
    expect(loyaltyData1.loyaltyTier).toBe('GOLD');
    expect(loyaltyData1.transactions.items[0].txType).toBe(LoyaltyTxType.EARN);

    // 4. Create coupon WELCOME20 -> validate -> place Order 2 -> apply coupon -> redeem loyalty points via LOYALTY_POINTS payment
    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/coupons`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'WELCOME20',
        name: 'Welcome 20% Off',
        couponType: CouponType.PERCENTAGE,
        discountValue: '20.00',
        minimumOrderAmount: '100.00',
        maximumDiscountAmount: '50.00',
        validFrom: '2026-01-01T00:00:00.000Z',
        validTo: '2027-12-31T23:59:59.000Z',
      })
      .expect(201);

    const valRes = await request(app.getHttpServer() as App)
      .post('/api/v1/coupons/validate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessId,
        code: 'WELCOME20',
        orderAmount: '200.00',
        customerId,
      })
      .expect(200);
    expect((valRes.body as { data: { valid: boolean; discountAmount: string } }).data.valid).toBe(
      true,
    );
    expect(
      (valRes.body as { data: { valid: boolean; discountAmount: string } }).data.discountAmount,
    ).toBe('40.00');

    const order2Res = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/orders`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        customerId,
        items: [{ menuItemId, quantity: 1 }],
      })
      .expect(201);
    const order2Id = (order2Res.body as { data: { id: string } }).data.id;

    const discountedOrder2Res = await request(app.getHttpServer() as App)
      .post(`/api/v1/orders/${order2Id}/discounts`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        discountType: DiscountType.COUPON,
        value: '0.00',
        label: 'Welcome 20% Off',
        code: 'WELCOME20',
      })
      .expect(201);
    expect(
      (discountedOrder2Res.body as { data: { discountAmount: string } }).data.discountAmount,
    ).toBe('40.00');
    const order2Total = (discountedOrder2Res.body as { data: { totalAmount: string } }).data
      .totalAmount;
    const cashTenderAmount = new Prisma.Decimal(order2Total).minus('5.00').toFixed(2);

    const pointsBeforeRedeem = Number(loyaltyData1.loyaltyPoints);
    const redeemRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/customers/${customerId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        outletId,
        points: '10.00',
        orderId: order2Id,
        notes: 'Redeem before checkout',
      })
      .expect(201);
    expect(Number((redeemRes.body as { data: { loyaltyPoints: string } }).data.loyaltyPoints)).toBe(
      Number((pointsBeforeRedeem - 10).toFixed(2)),
    );

    // Confirm and settle Order 2 with LOYALTY_POINTS (5.00) + CASH remainder
    await request(app.getHttpServer() as App)
      .patch(`/api/v1/outlets/${outletId}/orders/${order2Id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer() as App)
      .post(`/api/v1/orders/${order2Id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        payments: [
          { paymentMethod: PaymentMethod.LOYALTY_POINTS, amount: '5.00' },
          { paymentMethod: PaymentMethod.CASH, amount: cashTenderAmount },
        ],
      })
      .expect(201);

    // 5. Submit feedback & respond
    const fbRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/feedback`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId,
        orderId: order1Id,
        rating: FeedbackRating.FIVE,
        comment: 'Delicious food!',
        source: 'QR',
      })
      .expect(201);
    const feedbackId = (fbRes.body as { data: { id: string } }).data.id;

    const respondRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/feedback/${feedbackId}/respond`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: FeedbackStatus.RESOLVED,
        responseNotes: 'Thank you for dining with us!',
      })
      .expect(200);
    expect((respondRes.body as { data: { status: string } }).data.status).toBe(
      FeedbackStatus.RESOLVED,
    );

    // 6. Visit history & GDPR-compliant customer export (excludes suppressed MARKETING=false customer)
    const ordersRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/customers/${customerId}/orders`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (ordersRes.body as { data: { totalVisits: number; orders: unknown[] } }).data.totalVisits,
    ).toBe(2);
    expect((ordersRes.body as { data: { orders: unknown[] } }).data.orders.length).toBe(2);

    const exportRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${businessId}/customers/export`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const exportedIds = (
      exportRes.body as { data: { items: Array<{ id: string }>; excludedCount: number } }
    ).data.items.map((i) => i.id);
    expect(exportedIds).toContain(customerId);
    expect(exportedIds).not.toContain(suppressedId);
    expect((exportRes.body as { data: { excludedCount: number } }).data.excludedCount).toBe(1);
  });
});
