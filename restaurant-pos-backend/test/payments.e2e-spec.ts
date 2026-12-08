import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { hashPassword } from '../src/common/utils/crypto.util.js';
import { appConfig, type AppConfig } from '../src/config/app.config.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  BusinessStatus,
  InvoiceStatus,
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
  RefundStatus,
  RoleScope,
  ShiftStatus,
  TableStatus,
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
  process.env.SWAGGER_ENABLED = 'true';
  process.env.THROTTLE_LIMIT = '500';
});

import { AppModule } from '../src/app.module.js';

class InMemoryPaymentPrisma {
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
    address: string | null;
    phone: string | null;
    gstin: string | null;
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
  rolePermissions: Array<{ id: string; roleId: string; permissionId: string }> = [];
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
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByTokenId: string | null;
  }> = [];

  floorSections: Array<{
    id: string;
    outletId: string;
    name: string;
    sortOrder: number;
    isActive: boolean;
  }> = [];
  tables: Array<{
    id: string;
    outletId: string;
    sectionId: string;
    tableNumber: string;
    displayName: string | null;
    capacity: number;
    minCapacity: number;
    status: TableStatus;
    isActive: boolean;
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
  outletInvoiceSequences: Array<{ outletId: string; lastInvoiceSeq: number }> = [];
  orders: Array<Record<string, unknown>> = [];
  orderItems: Array<Record<string, unknown>> = [];
  orderTaxLines: Array<Record<string, unknown>> = [];
  kots: Array<Record<string, unknown>> = [];

  payments: Array<Record<string, unknown>> = [];
  invoices: Array<Record<string, unknown>> = [];
  refunds: Array<Record<string, unknown>> = [];
  cashierShifts: Array<Record<string, unknown>> = [];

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

  private hydrateOrder(o: Record<string, unknown>) {
    const id = String(o.id);
    const tableId = o.tableId as string | null;
    const table = tableId ? this.tables.find((t) => t.id === tableId) : null;
    const outlet = this.outlets.find((out) => out.id === o.outletId);
    return {
      ...o,
      outlet: outlet
        ? {
            id: outlet.id,
            businessId: outlet.businessId,
            name: outlet.name,
            address: outlet.address,
            phone: outlet.phone,
            gstin: outlet.gstin,
          }
        : undefined,
      table: table
        ? {
            id: table.id,
            tableNumber: table.tableNumber,
            displayName: table.displayName,
            sectionId: table.sectionId,
          }
        : null,
      items: this.orderItems.filter((i) => i.orderId === id).map((i) => ({ ...i, modifiers: [] })),
      discounts: [],
      taxLines: this.orderTaxLines.filter((t) => t.orderId === id),
      kots: this.kots.filter((k) => k.orderId === id),
    };
  }

  private hydrateKot(k: Record<string, unknown>) {
    const id = String(k.id);
    const order = this.orders.find((o) => o.id === k.orderId)!;
    const tableId = order.tableId as string | null;
    const table = tableId ? this.tables.find((t) => t.id === tableId) : null;
    return {
      ...k,
      order: {
        id: String(order.id),
        businessId: String(order.businessId),
        outletId: String(order.outletId),
        orderNumber: String(order.orderNumber),
        orderType: order.orderType as OrderType,
        status: order.status as OrderStatus,
        tableId,
        table: table ? { tableNumber: table.tableNumber } : null,
      },
      items: this.orderItems.filter((i) => i.kotId === id).map((i) => ({ ...i, modifiers: [] })),
    };
  }

  private hydrateInvoice(inv: Record<string, unknown>) {
    const outlet = this.outlets.find((o) => o.id === inv.outletId);
    const order = this.orders.find((o) => o.id === inv.orderId);
    return {
      ...inv,
      order: order
        ? { orderNumber: String(order.orderNumber), paidAmount: order.paidAmount }
        : { orderNumber: null, paidAmount: inv.paidAmount },
      outlet: outlet
        ? {
            id: outlet.id,
            businessId: outlet.businessId,
            name: outlet.name,
            address: outlet.address,
            phone: outlet.phone,
            gstin: outlet.gstin,
          }
        : null,
      payments: this.payments.filter((p) => p.orderId === inv.orderId),
    };
  }

  asPrismaService() {
    const tx = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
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
        findUnique: ({ where }: { where: { id?: string; email?: string; username?: string } }) => {
          const u = this.users.find(
            (x) =>
              (where.id && x.id === where.id) ||
              (where.email && x.email === where.email) ||
              (where.username && x.username === where.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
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
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const u = this.users.find((x) => x.id === where.id)!;
          Object.assign(u, data);
          return Promise.resolve(this.hydrateUser(u));
        },
      },
      refreshToken: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const rt = {
            id: (data.id as string | undefined) ?? randomUUID(),
            userId: String(data.userId),
            familyId: String(data.familyId),
            tokenHash: String(data.tokenHash),
            expiresAt: data.expiresAt as Date,
            revokedAt: null,
            replacedByTokenId: null,
          };
          this.refreshTokens.push(rt);
          return Promise.resolve(rt);
        },
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: randomUUID() }) },
      floorSection: {
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) =>
          Promise.resolve(
            this.floorSections.find(
              (s) =>
                (!where?.id || s.id === where.id) &&
                (!where?.outletId || s.outletId === where.outletId),
            ) ?? null,
          ),
      },
      table: {
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) => {
          const tbl = this.tables.find(
            (t) =>
              (!where?.id || t.id === where.id) &&
              (!where?.outletId || t.outletId === where.outletId),
          );
          return Promise.resolve(
            tbl
              ? {
                  ...tbl,
                  section: this.floorSections.find((s) => s.id === tbl.sectionId),
                  reservations: [],
                }
              : null,
          );
        },
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.tables.find((t) => t.id === where.id) ?? null),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const tbl = this.tables.find((t) => t.id === where.id)!;
          Object.assign(tbl, data);
          return Promise.resolve(tbl);
        },
      },
      menuItem: {
        findFirst: ({ where }: { where?: { id?: string; businessId?: string } } = {}) => {
          const mi = this.menuItems.find(
            (m) =>
              (!where?.id || m.id === where.id) &&
              (!where?.businessId || m.businessId === where.businessId),
          );
          return Promise.resolve(mi ? { ...mi, variants: [], modifierLinks: [] } : null);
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
          update: {
            lastOrderSeq?: { increment: number };
            lastKotSeq?: { increment: number };
          };
        }) => {
          let seq = this.outletOrderSequences.find((s) => s.outletId === where.outletId);
          if (!seq) {
            seq = { ...create };
            this.outletOrderSequences.push(seq);
          } else {
            if (update.lastOrderSeq?.increment) seq.lastOrderSeq += update.lastOrderSeq.increment;
            if (update.lastKotSeq?.increment) seq.lastKotSeq += update.lastKotSeq.increment;
          }
          return Promise.resolve({ ...seq });
        },
      },
      outletInvoiceSequence: {
        upsert: ({
          where,
          create,
          update,
        }: {
          where: { outletId: string };
          create: { outletId: string; lastInvoiceSeq: number };
          update: { lastInvoiceSeq?: { increment: number } };
        }) => {
          let seq = this.outletInvoiceSequences.find((s) => s.outletId === where.outletId);
          if (!seq) {
            seq = { ...create };
            this.outletInvoiceSequences.push(seq);
          } else if (update.lastInvoiceSeq?.increment) {
            seq.lastInvoiceSeq += update.lastInvoiceSeq.increment;
          }
          return Promise.resolve({ ...seq });
        },
      },
      order: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const order = {
            id: randomUUID(),
            businessId: String(data.businessId),
            outletId: String(data.outletId),
            orderNumber: String(data.orderNumber),
            orderType: data.orderType as OrderType,
            status: (data.status as OrderStatus) ?? OrderStatus.DRAFT,
            taxMode: (data.taxMode as TaxMode) ?? TaxMode.EXCLUSIVE,
            tableId: (data.tableId as string | null) ?? null,
            sectionId: (data.sectionId as string | null) ?? null,
            channelId: null,
            guestName: (data.guestName as string | null) ?? null,
            guestPhone: (data.guestPhone as string | null) ?? null,
            guestCount: (data.guestCount as number | null) ?? null,
            deliveryAddress: null,
            deliveryFee: new Prisma.Decimal('0'),
            aggregatorOrderId: null,
            aggregatorPlatform: null,
            subtotal: new Prisma.Decimal('0'),
            discountAmount: new Prisma.Decimal('0'),
            taxAmount: new Prisma.Decimal('0'),
            serviceCharge: new Prisma.Decimal('0'),
            roundingAmount: new Prisma.Decimal('0'),
            totalAmount: new Prisma.Decimal('0'),
            paidAmount: new Prisma.Decimal('0'),
            balanceDue: new Prisma.Decimal('0'),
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
        findFirst: ({ where }: { where: { id?: string; outletId?: string } }) => {
          const found = this.orders.find(
            (o) =>
              (!where.id || o.id === where.id) &&
              (!where.outletId || o.outletId === where.outletId),
          );
          return Promise.resolve(found ? this.hydrateOrder(found) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const found = this.orders.find((o) => o.id === where.id);
          return Promise.resolve(found ? this.hydrateOrder(found) : null);
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const found = this.orders.find((o) => o.id === where.id)!;
          return Promise.resolve(this.hydrateOrder(found));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const o = this.orders.find((x) => x.id === where.id)!;
          Object.assign(o, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateOrder(o));
        },
        count: ({
          where,
        }: {
          where?: { tableId?: string; id?: { not?: string }; status?: { in?: OrderStatus[] } };
        } = {}) => {
          const c = this.orders.filter(
            (o) =>
              (!where?.tableId || o.tableId === where.tableId) &&
              (!where?.id?.not || o.id !== where.id.not) &&
              (!where?.status?.in || where.status.in.includes(o.status as OrderStatus)),
          ).length;
          return Promise.resolve(c);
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
            sku: (data.sku as string | null) ?? null,
            taxClassCode: (data.taxClassCode as string | null) ?? null,
            quantity: Number(data.quantity),
            unitPrice: new Prisma.Decimal(data.unitPrice as string | Prisma.Decimal),
            taxRate: new Prisma.Decimal('0'),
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
          Object.assign(item, data, { updatedAt: new Date() });
          return Promise.resolve(item);
        },
        updateMany: ({
          where,
          data,
        }: {
          where?: { id?: { in?: string[] } };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const item of this.orderItems) {
            if (where?.id?.in && !where.id.in.includes(String(item.id))) continue;
            Object.assign(item, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
      orderDiscount: { findMany: () => Promise.resolve([]) },
      orderTaxLine: {
        deleteMany: ({ where }: { where: { orderId: string } }) => {
          this.orderTaxLines = this.orderTaxLines.filter((t) => t.orderId !== where.orderId);
          return Promise.resolve({ count: 0 });
        },
        createMany: ({ data }: { data: Array<Record<string, unknown>> }) => {
          for (const t of data) {
            this.orderTaxLines.push({ id: randomUUID(), ...t });
          }
          return Promise.resolve({ count: data.length });
        },
      },
      kot: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const k = {
            id: randomUUID(),
            orderId: String(data.orderId),
            outletId: String(data.outletId),
            kotNumber: String(data.kotNumber),
            status: (data.status as KotStatus) ?? KotStatus.SENT,
            stationCode: (data.stationCode as string | null) ?? null,
            sentAt: (data.sentAt as Date | null) ?? null,
            acceptedAt: null,
            preparedAt: null,
            readyAt: null,
            bumpedAt: null,
            rejectedAt: null,
            rejectReason: null,
            refiredFromKotId: null,
            createdById: String(data.createdById),
            createdAt: now,
            updatedAt: now,
          };
          this.kots.push(k);
          return Promise.resolve(this.hydrateKot(k));
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const found = this.kots.find((k) => k.id === where.id)!;
          return Promise.resolve(this.hydrateKot(found));
        },
      },
      kitchenStation: {
        findMany: () => Promise.resolve([]),
        findFirst: () => Promise.resolve(null),
      },
      kitchenDisplaySession: {
        create: ({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({ id: randomUUID(), ...data }),
        updateMany: () => Promise.resolve({ count: 0 }),
      },
      payment: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const p = {
            id: randomUUID(),
            ...data,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            createdAt: now,
            updatedAt: now,
          };
          this.payments.push(p);
          return Promise.resolve(p);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const p = this.payments.find((x) => x.id === where.id);
          if (!p) return Promise.resolve(null);
          const outlet = this.outlets.find((o) => o.id === p.outletId);
          return Promise.resolve({
            ...p,
            outlet: outlet ? { id: outlet.id, businessId: outlet.businessId } : undefined,
            refunds: this.refunds.filter((r) => r.paymentId === p.id),
          });
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const p = this.payments.find((x) => x.id === where.id)!;
          return Promise.resolve(p);
        },
        findMany: ({
          where,
        }: {
          where?: {
            outletId?: string;
            orderId?: string;
            paymentMethod?: PaymentMethod;
            status?: PaymentStatus | { notIn?: PaymentStatus[] };
            OR?: Array<{ shiftId?: string | null; processedById?: string }>;
          };
        } = {}) => {
          const list = this.payments.filter((p) => {
            if (where?.outletId && p.outletId !== where.outletId) return false;
            if (where?.orderId && p.orderId !== where.orderId) return false;
            if (where?.paymentMethod && p.paymentMethod !== where.paymentMethod) return false;
            if (typeof where?.status === 'string' && p.status !== where.status) return false;
            if (
              typeof where?.status === 'object' &&
              where.status?.notIn &&
              where.status.notIn.includes(p.status as PaymentStatus)
            ) {
              return false;
            }
            if (where?.OR) {
              const matched = where.OR.some(
                (cond) =>
                  (cond.shiftId && p.shiftId === cond.shiftId) ||
                  (cond.shiftId === null &&
                    p.shiftId === null &&
                    cond.processedById === p.processedById),
              );
              if (!matched) return false;
            }
            return true;
          });
          return Promise.resolve(list);
        },
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.payments.filter((p) => !where?.outletId || p.outletId === where.outletId).length,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const p = this.payments.find((x) => x.id === where.id)!;
          Object.assign(p, data, { updatedAt: new Date() });
          return Promise.resolve(p);
        },
        updateMany: ({
          where,
          data,
        }: {
          where?: { orderId?: string; invoiceId?: null };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const p of this.payments) {
            if (where?.orderId && p.orderId !== where.orderId) continue;
            if (where?.invoiceId === null && p.invoiceId !== null) continue;
            Object.assign(p, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
      invoice: {
        findFirst: ({
          where,
        }: {
          where?: { orderId?: string; status?: { in?: InvoiceStatus[] } };
        } = {}) => {
          const inv = this.invoices.find(
            (x) =>
              (!where?.orderId || x.orderId === where.orderId) &&
              (!where?.status?.in || where.status.in.includes(x.status as InvoiceStatus)),
          );
          return Promise.resolve(inv ? this.hydrateInvoice(inv) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const inv = this.invoices.find((x) => x.id === where.id);
          return Promise.resolve(inv ? this.hydrateInvoice(inv) : null);
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const inv = this.invoices.find((x) => x.id === where.id)!;
          return Promise.resolve(this.hydrateInvoice(inv));
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const inv = {
            id: randomUUID(),
            ...data,
            printCount: 0,
            lastPrintedAt: null,
            cancelledAt: null,
            cancelReason: null,
            cancelledById: null,
            creditNoteReference: null,
            createdAt: now,
            updatedAt: now,
          };
          this.invoices.push(inv);
          return Promise.resolve(this.hydrateInvoice(inv));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const inv = this.invoices.find((x) => x.id === where.id)!;
          if (
            data.printCount &&
            typeof data.printCount === 'object' &&
            'increment' in data.printCount
          ) {
            inv.printCount =
              Number(inv.printCount) + Number((data.printCount as { increment: number }).increment);
            const rest = { ...data };
            delete rest.printCount;
            Object.assign(inv, rest, { updatedAt: new Date() });
          } else {
            Object.assign(inv, data, { updatedAt: new Date() });
          }
          return Promise.resolve(this.hydrateInvoice(inv));
        },
        findMany: ({ where }: { where?: { outletId?: string; status?: InvoiceStatus } } = {}) =>
          Promise.resolve(
            this.invoices
              .filter(
                (i) =>
                  (!where?.outletId || i.outletId === where.outletId) &&
                  (!where?.status || i.status === where.status),
              )
              .map((i) => this.hydrateInvoice(i)),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.invoices.filter((i) => !where?.outletId || i.outletId === where.outletId).length,
          ),
      },
      refund: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const r = {
            id: randomUUID(),
            ...data,
            approvedById: null,
            rejectedById: null,
            approvalNotes: null,
            requestedAt: now,
            approvedAt: null,
            rejectedAt: null,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.refunds.push(r);
          return Promise.resolve(r);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const r = this.refunds.find((x) => x.id === where.id);
          if (!r) return Promise.resolve(null);
          const outlet = this.outlets.find((o) => o.id === r.outletId);
          return Promise.resolve({
            ...r,
            outlet: outlet ? { id: outlet.id, businessId: outlet.businessId } : undefined,
          });
        },
        findMany: ({
          where,
        }: {
          where?: {
            outletId?: string;
            paymentId?: string | { in?: string[] };
            status?: RefundStatus | { in?: RefundStatus[] };
          };
        } = {}) => {
          const list = this.refunds.filter((r) => {
            if (where?.outletId && r.outletId !== where.outletId) return false;
            if (typeof where?.paymentId === 'string' && r.paymentId !== where.paymentId) {
              return false;
            }
            if (
              typeof where?.paymentId === 'object' &&
              where.paymentId?.in &&
              !where.paymentId.in.includes(String(r.paymentId))
            ) {
              return false;
            }
            if (typeof where?.status === 'string' && r.status !== where.status) return false;
            if (
              typeof where?.status === 'object' &&
              where.status?.in &&
              !where.status.in.includes(r.status as RefundStatus)
            ) {
              return false;
            }
            return true;
          });
          return Promise.resolve(list);
        },
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.refunds.filter((r) => !where?.outletId || r.outletId === where.outletId).length,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const r = this.refunds.find((x) => x.id === where.id)!;
          Object.assign(r, data, { updatedAt: new Date() });
          return Promise.resolve(r);
        },
      },
      cashierShift: {
        findFirst: ({
          where,
        }: {
          where?: { id?: string; outletId?: string; cashierId?: string; status?: ShiftStatus };
        } = {}) =>
          Promise.resolve(
            this.cashierShifts.find(
              (s) =>
                (!where?.id || s.id === where.id) &&
                (!where?.outletId || s.outletId === where.outletId) &&
                (!where?.cashierId || s.cashierId === where.cashierId) &&
                (!where?.status || s.status === where.status),
            ) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const s = {
            id: randomUUID(),
            ...data,
            closingBalance: null,
            expectedBalance: null,
            variance: null,
            varianceReason: null,
            closedAt: null,
            managerApprovedById: null,
            createdAt: now,
            updatedAt: now,
          };
          this.cashierShifts.push(s);
          return Promise.resolve(s);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const s = this.cashierShifts.find((x) => x.id === where.id)!;
          Object.assign(s, data, { updatedAt: new Date() });
          return Promise.resolve(s);
        },
        findMany: ({ where }: { where?: { outletId?: string; status?: ShiftStatus } } = {}) =>
          Promise.resolve(
            this.cashierShifts.filter(
              (s) =>
                (!where?.outletId || s.outletId === where.outletId) &&
                (!where?.status || s.status === where.status),
            ),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.cashierShifts.filter((s) => !where?.outletId || s.outletId === where.outletId)
              .length,
          ),
      },
    };

    return {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    };
  }
}

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event '${event}'`));
    }, timeoutMs);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

describe('Step 9 — Payment, Billing, Invoices, Refunds & Shifts (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryPaymentPrisma;
  let wsBaseUrl: string;
  let managerToken: string;
  let cashierToken: string;

  const businessAId = '11111111-1111-4111-8111-111111111111';
  const outletA1Id = '22222222-2222-4222-8222-222222222222';
  const managerA1Id = '33333333-3333-4333-8333-333333333331';
  const cashierA1Id = '33333333-3333-4333-8333-333333333332';
  const catMainId = '44444444-4444-4444-8444-444444444441';
  const item200Id = '55555555-5555-4555-8555-555555555551';

  async function loginAs(username: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier: username, password: 'Password@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryPaymentPrisma();

    store.businesses.push({
      id: businessAId,
      name: 'Spice Route Hospitality',
      code: 'SRH',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({
      businessId: businessAId,
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
    });
    store.outlets.push({
      id: outletA1Id,
      businessId: businessAId,
      name: 'Spice Downtown',
      code: 'SP_DT',
      address: '100 Feet Road, Indiranagar',
      phone: '+919900112233',
      gstin: '29AABCS1234F1Z2',
      timezone: 'Asia/Kolkata',
      status: OutletStatus.ACTIVE,
      isActive: true,
    });
    store.outletSettings.push({
      outletId: outletA1Id,
      timezone: 'Asia/Kolkata',
      operationalStatus: OutletOperationalStatus.OPEN,
      // Zero default tax rate to verify exact ₹200.00 partial-payment arithmetic cleanly
      preferences: { defaultTaxRate: 0, roundingMethod: 'NONE' },
    });
    store.menuCategories.push({ id: catMainId, businessId: businessAId, name: 'Mains' });
    store.menuItems.push({
      id: item200Id,
      businessId: businessAId,
      categoryId: catMainId,
      name: 'Butter Paneer Masala',
      sku: 'BPM-200',
      itemType: MenuItemType.VEG,
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: null,
      status: MenuRecordStatus.ACTIVE,
    });

    const permIdByCode = new Map<string, string>();
    for (const p of SYSTEM_PERMISSIONS_CATALOG) {
      const id = randomUUID();
      permIdByCode.set(p.code, id);
      store.permissions.push({
        id,
        code: p.code,
        name: p.name,
        module: p.module,
        isSystem: p.isSystem,
      });
    }

    const roleIdByCode = new Map<string, string>();
    for (const r of SYSTEM_ROLES_CATALOG) {
      const id = randomUUID();
      roleIdByCode.set(r.code, id);
      store.roles.push({
        id,
        code: r.code,
        name: r.name,
        scope: r.scope,
        hierarchyLevel: r.hierarchyLevel,
        isSystem: r.isSystem,
        isActive: true,
      });
      for (const pCode of r.permissions) {
        const permId = permIdByCode.get(pCode);
        if (permId) {
          store.rolePermissions.push({ id: randomUUID(), roleId: id, permissionId: permId });
        }
      }
    }

    const pwdHash = await hashPassword('Password@123');
    store.users.push(
      {
        id: managerA1Id,
        name: 'Pay Manager',
        email: 'mgrpay@test.com',
        username: 'mgrpay',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierA1Id,
        name: 'Pay Cashier',
        email: 'cashpay@test.com',
        username: 'cashpay',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );
    store.businessUsers.push(
      { userId: managerA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: cashierA1Id, businessId: businessAId, isOwner: false, isActive: true },
    );
    store.userOutletAccess.push(
      { userId: managerA1Id, outletId: outletA1Id, isActive: true },
      { userId: cashierA1Id, outletId: outletA1Id, isActive: true },
    );
    store.userRoles.push(
      {
        userId: managerA1Id,
        roleId: roleIdByCode.get('MANAGER')!,
        businessId: businessAId,
        outletId: outletA1Id,
      },
      {
        userId: cashierA1Id,
        roleId: roleIdByCode.get('CASHIER')!,
        businessId: businessAId,
        outletId: outletA1Id,
      },
    );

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
    setupSwagger(expressApp, expressApp.get<AppConfig>(appConfig.KEY));
    await expressApp.listen(0);

    app = expressApp;
    wsBaseUrl = await expressApp.getUrl();

    managerToken = await loginAs('mgrpay', '10.80.0.1');
    cashierToken = await loginAs('cashpay', '10.80.0.2');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('executes full payment + invoice, partial payments, refund approval, shift close, and payment:completed WebSocket event', async () => {
    // 1. Open cashier shift with ₹2000.00 float + block duplicate OPEN shift
    const openShiftRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/shifts/open`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ openingBalance: '2000.00', denominations: { '500': 4 } })
      .expect(201);
    expect((openShiftRes.body as { data: { status: string } }).data.status).toBe(ShiftStatus.OPEN);

    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/shifts/open`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ openingBalance: '500.00' })
      .expect(409);

    // Connect a POS WebSocket listener on outlet room for payment:completed
    const posSocket = io(wsBaseUrl, {
      transports: ['websocket'],
      extraHeaders: { Authorization: `Bearer ${managerToken}` },
    });
    await waitForEvent<void>(posSocket, 'connect');
    await new Promise((resolve) => {
      posSocket.emit('kitchen:join', { outletId: outletA1Id, deviceId: 'pos-register-1' }, resolve);
    });

    // 2. Full payment flow: create order -> confirm -> send KOT -> collect payment -> generate invoice
    const order1Res = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        guestName: 'Rohan',
        items: [{ menuItemId: item200Id, quantity: 1 }],
      })
      .expect(201);
    const order1Id = (order1Res.body as { data: { id: string } }).data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${order1Id}/confirm`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);

    // Send KOT (requires kitchen.manage_kot -> Manager)
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${order1Id}/kot`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({})
      .expect(201);

    const paymentWsPromise = waitForEvent<{
      paymentId: string;
      orderId: string;
      amount: string;
      orderCompleted: boolean;
    }>(posSocket, 'payment:completed');

    const pay1Res = await request(app.getHttpServer())
      .post(`/api/v1/orders/${order1Id}/payments`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ paymentMethod: PaymentMethod.CASH, amount: '200.00' })
      .expect(201);

    const pay1Data = (
      pay1Res.body as {
        data: {
          orderStatus: string;
          balanceDue: string;
          payments: Array<{ id: string; status: string }>;
        };
      }
    ).data;
    expect(pay1Data.orderStatus).toBe(OrderStatus.COMPLETED);
    expect(pay1Data.balanceDue).toBe('0.00');
    const payment1Id = pay1Data.payments[0].id;

    const paymentWsEvt = await paymentWsPromise;
    expect(paymentWsEvt).toMatchObject({
      paymentId: payment1Id,
      orderId: order1Id,
      amount: '200.00',
      orderCompleted: true,
    });
    posSocket.close();

    // Issue invoice -> verify PDF-ready payload + idempotency + printCount
    const invRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${order1Id}/invoice`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ guestGstin: '29GGGGG1314R9Z6' })
      .expect(201);
    const invData = (
      invRes.body as {
        data: {
          id: string;
          invoiceNumber: string;
          itemLines: unknown[];
          outlet: { gstin: string };
          payments: unknown[];
        };
      }
    ).data;
    expect(invData.invoiceNumber).toMatch(/^INV-\d{4}-0001$/);
    expect(invData.itemLines).toHaveLength(1);
    expect(invData.outlet.gstin).toBe('29AABCS1234F1Z2');
    expect(invData.payments).toHaveLength(1);

    // Calling invoice endpoint a second time returns existing invoice
    const invSecondRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${order1Id}/invoice`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(201);
    expect((invSecondRes.body as { data: { id: string } }).data.id).toBe(invData.id);

    const printRes = await request(app.getHttpServer())
      .post(`/api/v1/invoices/${invData.id}/print`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect((printRes.body as { data: { printCount: number } }).data.printCount).toBe(1);

    // 3. Partial payment flow: ₹100 on ₹200 -> balanceDue = 100 -> remaining ₹100 -> COMPLETED
    const order2Res = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        items: [{ menuItemId: item200Id, quantity: 1 }],
      })
      .expect(201);
    const order2Id = (order2Res.body as { data: { id: string } }).data.id;

    const partialRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${order2Id}/payments`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ paymentMethod: PaymentMethod.CASH, amount: '100.00' })
      .expect(201);
    expect(
      (partialRes.body as { data: { balanceDue: string; orderStatus: string } }).data,
    ).toMatchObject({
      balanceDue: '100.00',
      orderStatus: OrderStatus.DRAFT,
    });

    const settleRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${order2Id}/payments`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ paymentMethod: PaymentMethod.CARD, amount: '100.00' })
      .expect(201);
    expect(
      (settleRes.body as { data: { balanceDue: string; orderStatus: string } }).data,
    ).toMatchObject({
      balanceDue: '0.00',
      orderStatus: OrderStatus.COMPLETED,
    });

    // 4. Refund flow: Cashier denied (403) -> Manager requests refund -> approves -> payment REFUNDED
    await request(app.getHttpServer())
      .post(`/api/v1/payments/${payment1Id}/refunds`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ amount: '200.00', reason: 'Cashier should not request' })
      .expect(403);

    const refundReqRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/${payment1Id}/refunds`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ amount: '200.00', reason: 'Customer order returned' })
      .expect(201);
    const refundId = (refundReqRes.body as { data: { id: string } }).data.id;

    const approveRes = await request(app.getHttpServer())
      .patch(`/api/v1/refunds/${refundId}/approve`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ approvalNotes: 'Approved by manager' })
      .expect(200);
    expect((approveRes.body as { data: { status: string } }).data.status).toBe(
      RefundStatus.APPROVED,
    );

    const order1PaymentsRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order1Id}/payments`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect(
      (order1PaymentsRes.body as { data: { payments: Array<{ status: string }> } }).data.payments[0]
        .status,
    ).toBe(PaymentStatus.REFUNDED);

    // 5. Close cashier shift:
    // opening (2000) + cash collected (200 + 100 = 300) - cash refunded (200) = 2100.00 expected
    // Actual counted closingBalance = 2150.00 -> variance = +50.00
    const closeShiftRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/shifts/close`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ closingBalance: '2150.00', varianceReason: 'Extra tip kept in register' })
      .expect(200);
    expect(
      (
        closeShiftRes.body as {
          data: { status: string; expectedBalance: string; variance: string };
        }
      ).data,
    ).toMatchObject({
      status: ShiftStatus.CLOSED,
      expectedBalance: '2100.00',
      variance: '50.00',
    });

    // 6. Cancel invoice with reason -> generates credit note reference
    const cancelInvRes = await request(app.getHttpServer())
      .post(`/api/v1/invoices/${invData.id}/cancel`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reason: 'Customer refund finalized' })
      .expect(200);
    expect(
      (cancelInvRes.body as { data: { status: string; creditNoteReference: string } }).data,
    ).toMatchObject({
      status: InvoiceStatus.CANCELLED,
      creditNoteReference: `CN-${invData.invoiceNumber}`,
    });

    // 7. Verify Swagger documents Step 9 routes
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/orders/{orderId}/payments');
    expect(paths).toContain('/api/v1/orders/{orderId}/invoice');
    expect(paths).toContain('/api/v1/payments/{paymentId}/refunds');
    expect(paths).toContain('/api/v1/outlets/{outletId}/shifts/open');
    expect(paths).toContain('/api/v1/outlets/{outletId}/shifts/close');
  });
});
