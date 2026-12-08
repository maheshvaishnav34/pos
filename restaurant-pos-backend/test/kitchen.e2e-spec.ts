import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { io as createSocketClient, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe.js';
import { hashPassword } from '../src/common/utils/crypto.util.js';
import { appConfig, type AppConfig } from '../src/config/app.config.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  BusinessStatus,
  KotStatus,
  MenuItemType,
  MenuRecordStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  Prisma,
  RoleScope,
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

interface MemKitchenStation {
  id: string;
  outletId: string;
  name: string;
  code: string;
  itemCategories: string[];
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemKdsSession {
  id: string;
  outletId: string;
  stationId: string | null;
  deviceId: string;
  socketId: string | null;
  connectedAt: Date;
  disconnectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

class InMemoryKitchenPrisma {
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
  reservations: Array<{ id: string; outletId: string; tableId: string | null; status: string }> =
    [];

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
  orders: Array<Record<string, unknown>> = [];
  orderItems: Array<Record<string, unknown>> = [];
  orderTaxLines: Array<Record<string, unknown>> = [];
  kots: Array<Record<string, unknown>> = [];

  kitchenStations: MemKitchenStation[] = [];
  kitchenDisplaySessions: MemKdsSession[] = [];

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
    return {
      ...o,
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
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: randomUUID() }),
      },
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
          return Promise.resolve({
            ...tbl,
            section: this.floorSections.find((s) => s.id === tbl.sectionId),
            reservations: [],
          });
        },
      },
      menuCategory: {
        findMany: ({ where }: { where?: { id?: { in?: string[] }; businessId?: string } } = {}) =>
          Promise.resolve(
            this.menuCategories.filter(
              (c) =>
                (!where?.businessId || c.businessId === where.businessId) &&
                (!where?.id?.in || where.id.in.includes(c.id)),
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
            guestName: null,
            guestPhone: null,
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
        findUnique: ({ where }: { where: { id: string } }) => {
          const found = this.orders.find((o) => o.id === where.id);
          return Promise.resolve(found ? this.hydrateOrder(found) : null);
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
          where?: { kotId?: string; id?: { in?: string[] } };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const item of this.orderItems) {
            if (where?.kotId && item.kotId !== where.kotId) continue;
            if (where?.id?.in && !where.id.in.includes(String(item.id))) continue;
            Object.assign(item, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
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
        findUnique: ({ where }: { where: { id: string } }) => {
          const found = this.kots.find((k) => k.id === where.id);
          return Promise.resolve(found ? this.hydrateKot(found) : null);
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const found = this.kots.find((k) => k.id === where.id)!;
          return Promise.resolve(this.hydrateKot(found));
        },
        findMany: ({
          where,
        }: {
          where?: {
            outletId?: string;
            orderId?: string;
            status?: { not?: KotStatus; notIn?: KotStatus[] };
            order?: { status?: { notIn?: OrderStatus[] } };
          };
        } = {}) => {
          const list = this.kots.filter((k) => {
            if (where?.outletId && k.outletId !== where.outletId) return false;
            if (where?.orderId && k.orderId !== where.orderId) return false;
            if (where?.status?.not && k.status === where.status.not) return false;
            if (where?.status?.notIn && where.status.notIn.includes(k.status as KotStatus)) {
              return false;
            }
            if (where?.order?.status?.notIn) {
              const parent = this.orders.find((o) => o.id === k.orderId);
              if (parent && where.order.status.notIn.includes(parent.status as OrderStatus)) {
                return false;
              }
            }
            return true;
          });
          return Promise.resolve(list.map((k) => this.hydrateKot(k)));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const k = this.kots.find((x) => x.id === where.id)!;
          Object.assign(k, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateKot(k));
        },
      },
      kitchenStation: {
        findFirst: ({
          where,
        }: {
          where?: { id?: string | { not?: string }; outletId?: string; code?: string };
        } = {}) =>
          Promise.resolve(
            this.kitchenStations.find((s) => {
              if (where?.outletId && s.outletId !== where.outletId) return false;
              if (typeof where?.id === 'string' && s.id !== where.id) return false;
              if (typeof where?.id === 'object' && where.id?.not && s.id === where.id.not) {
                return false;
              }
              if (where?.code && s.code !== where.code) return false;
              return true;
            }) ?? null,
          ),
        findMany: ({ where }: { where?: { outletId?: string; isActive?: boolean } } = {}) =>
          Promise.resolve(
            this.kitchenStations
              .filter(
                (s) =>
                  (!where?.outletId || s.outletId === where.outletId) &&
                  (where?.isActive === undefined || s.isActive === where.isActive),
              )
              .sort((a, b) => a.sortOrder - b.sortOrder),
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const st: MemKitchenStation = {
            id: randomUUID(),
            outletId: String(data.outletId),
            name: String(data.name),
            code: String(data.code),
            itemCategories: (data.itemCategories as string[] | undefined) ?? [],
            isActive: data.isActive !== false,
            sortOrder: Number(data.sortOrder ?? 0),
            createdAt: now,
            updatedAt: now,
          };
          this.kitchenStations.push(st);
          return Promise.resolve(st);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const st = this.kitchenStations.find((x) => x.id === where.id)!;
          Object.assign(st, data, { updatedAt: new Date() });
          return Promise.resolve(st);
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.kitchenStations.findIndex((x) => x.id === where.id);
          const [removed] = this.kitchenStations.splice(idx, 1);
          return Promise.resolve(removed);
        },
      },
      kitchenDisplaySession: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const sess: MemKdsSession = {
            id: randomUUID(),
            outletId: String(data.outletId),
            stationId: (data.stationId as string | null) ?? null,
            deviceId: String(data.deviceId),
            socketId: (data.socketId as string | null) ?? null,
            connectedAt: (data.connectedAt as Date | undefined) ?? now,
            disconnectedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.kitchenDisplaySessions.push(sess);
          return Promise.resolve(sess);
        },
        updateMany: ({
          where,
          data,
        }: {
          where?: { socketId?: string; outletId?: string; disconnectedAt?: null };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const s of this.kitchenDisplaySessions) {
            if (where?.socketId && s.socketId !== where.socketId) continue;
            if (where?.outletId && s.outletId !== where.outletId) continue;
            if (where?.disconnectedAt === null && s.disconnectedAt !== null) continue;
            Object.assign(s, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
      },
    };

    return {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    };
  }
}

function connectSocket(
  url: string,
  options: { headers?: Record<string, string>; query?: Record<string, string> },
): ClientSocket {
  return createSocketClient(url, {
    transports: ['websocket'],
    reconnection: false,
    ...(options.headers ? { extraHeaders: options.headers } : {}),
    ...(options.query ? { query: options.query } : {}),
  });
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event '${event}'`));
    }, timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('KDS & Real-Time WebSocket Gateway (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryKitchenPrisma;
  let wsBaseUrl: string;

  const businessAId = '11100000-0000-4000-8000-000000000031';
  const outletA1Id = '22200000-0000-4000-8000-000000000031';
  const sectionA1Id = '33300000-0000-4000-8000-000000000031';
  const tableA1Id = '44400000-0000-4000-8000-000000000031';
  const catGrillId = '55500000-0000-4000-8000-000000000031';
  const catDrinksId = '55500000-0000-4000-8000-000000000032';
  const tikkaItemId = '66600000-0000-4000-8000-000000000031';

  const managerA1Id = '77700000-0000-4000-8000-000000000031';
  const chefA1Id = '77700000-0000-4000-8000-000000000032';
  const cashierA1Id = '77700000-0000-4000-8000-000000000033';

  let managerToken: string;
  let chefToken: string;
  let cashierToken: string;

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'TestPass@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryKitchenPrisma();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push({
      id: businessAId,
      name: 'Spice Garden KDS',
      code: 'SPICE_KDS',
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
      code: 'A1',
      timezone: 'Asia/Kolkata',
      status: OutletStatus.ACTIVE,
      isActive: true,
    });
    store.outletSettings.push({
      outletId: outletA1Id,
      timezone: 'Asia/Kolkata',
      operationalStatus: OutletOperationalStatus.OPEN,
      preferences: { taxMode: 'EXCLUSIVE', defaultTaxRate: 5, discountLimit: 10 },
    });
    store.floorSections.push({
      id: sectionA1Id,
      outletId: outletA1Id,
      name: 'Main Floor',
      sortOrder: 0,
      isActive: true,
    });
    store.tables.push({
      id: tableA1Id,
      outletId: outletA1Id,
      sectionId: sectionA1Id,
      tableNumber: 'T-01',
      displayName: 'Table 1',
      capacity: 4,
      minCapacity: 1,
      status: TableStatus.AVAILABLE,
      isActive: true,
    });
    store.menuCategories.push(
      { id: catGrillId, businessId: businessAId, name: 'Tandoor Starters' },
      { id: catDrinksId, businessId: businessAId, name: 'Mocktails' },
    );
    store.menuItems.push({
      id: tikkaItemId,
      businessId: businessAId,
      categoryId: catGrillId,
      name: 'Paneer Tikka',
      sku: 'PNR-KDS-01',
      itemType: MenuItemType.VEG,
      basePrice: new Prisma.Decimal('250.00'),
      taxClassCode: 'GST_5',
      status: MenuRecordStatus.ACTIVE,
    });

    for (const perm of SYSTEM_PERMISSIONS_CATALOG) {
      const id = randomUUID();
      permIdByCode.set(perm.code, id);
      store.permissions.push({
        id,
        code: perm.code,
        name: perm.name,
        module: perm.module,
        isSystem: perm.isSystem,
      });
    }
    for (const roleDef of SYSTEM_ROLES_CATALOG) {
      const id = randomUUID();
      roleIdByCode.set(roleDef.code, id);
      store.roles.push({
        id,
        code: roleDef.code,
        name: roleDef.name,
        scope: roleDef.scope,
        hierarchyLevel: roleDef.hierarchyLevel,
        isSystem: roleDef.isSystem,
        isActive: true,
      });
      for (const permCode of roleDef.permissions) {
        store.rolePermissions.push({
          id: randomUUID(),
          roleId: id,
          permissionId: permIdByCode.get(permCode)!,
        });
      }
    }

    const passHash = await hashPassword('TestPass@123');
    store.users.push(
      {
        id: managerA1Id,
        name: 'Manager KDS',
        email: 'mgr@kds.test',
        username: 'mgrkds',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: chefA1Id,
        name: 'Chef KDS',
        email: 'chef@kds.test',
        username: 'chefkds',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierA1Id,
        name: 'Cashier KDS',
        email: 'cash@kds.test',
        username: 'cashkds',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );

    store.businessUsers.push(
      { userId: managerA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: chefA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: cashierA1Id, businessId: businessAId, isOwner: false, isActive: true },
    );
    store.userOutletAccess.push(
      { userId: managerA1Id, outletId: outletA1Id, isActive: true },
      { userId: chefA1Id, outletId: outletA1Id, isActive: true },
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
        userId: chefA1Id,
        roleId: roleIdByCode.get('HEAD_CHEF')!,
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

    managerToken = await loginAs('mgrkds', '10.70.0.1');
    chefToken = await loginAs('chefkds', '10.70.0.2');
    cashierToken = await loginAs('cashkds', '10.70.0.3');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('rejects unauthenticated WebSocket clients, manages stations & KDS bootstrap, and routes kot:new + status updates over Socket.IO', async () => {
    // 1. Unauthorized WebSocket connection (no JWT) must be refused
    const unauthSocket = connectSocket(wsBaseUrl, {});
    const connectErr = await waitForEvent<Error>(unauthSocket, 'connect_error');
    expect(connectErr).toBeDefined();
    expect(unauthSocket.connected).toBe(false);
    unauthSocket.close();

    // 2. RBAC check: Cashier lacks kitchen.stations.manage -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/kitchen/stations`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ name: 'Bar', code: 'BAR', itemCategories: [catDrinksId] })
      .expect(403);

    // 3. Manager creates TANDOOR and BAR stations mapped to categories
    const tandoorRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/kitchen/stations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Tandoor Station',
        code: 'TANDOOR',
        itemCategories: [catGrillId],
        sortOrder: 1,
      })
      .expect(201);
    const tandoorId = (tandoorRes.body as { data: { id: string } }).data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/kitchen/stations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Bar Station',
        code: 'BAR',
        itemCategories: [catDrinksId],
        sortOrder: 2,
      })
      .expect(201);

    // 4. Connect TANDOOR socket via Authorization header and BAR socket via query param token
    const tandoorSocket = connectSocket(wsBaseUrl, {
      headers: { Authorization: `Bearer ${chefToken}` },
    });
    await waitForEvent<void>(tandoorSocket, 'connect');

    const barSocket = connectSocket(wsBaseUrl, {
      query: { token: chefToken },
    });
    await waitForEvent<void>(barSocket, 'connect');

    const joinTandoorAck = await new Promise<{ joined: boolean; rooms: string[] }>((resolve) => {
      tandoorSocket.emit(
        'kitchen:join',
        { outletId: outletA1Id, stationCode: 'TANDOOR', deviceId: 'kds-tandoor-1' },
        resolve,
      );
    });
    expect(joinTandoorAck.joined).toBe(true);
    expect(joinTandoorAck.rooms).toContain(`outlet:${outletA1Id}:station:TANDOOR`);

    const joinBarAck = await new Promise<{ joined: boolean; rooms: string[] }>((resolve) => {
      barSocket.emit(
        'kitchen:join',
        { outletId: outletA1Id, stationCode: 'BAR', deviceId: 'kds-bar-1' },
        resolve,
      );
    });
    expect(joinBarAck.joined).toBe(true);

    // Verify KDS diagnostic sessions recorded
    expect(store.kitchenDisplaySessions.filter((s) => s.disconnectedAt === null)).toHaveLength(2);

    // Track unexpected kot:new on BAR station (routing isolation verification)
    let barReceivedKotNew = false;
    barSocket.on('kot:new', () => {
      barReceivedKotNew = true;
    });

    // 5. Create order with Tandoor item -> table:status_changed event emitted on outlet room
    const tableOccupiedPromise = waitForEvent<{ tableId: string; status: string }>(
      tandoorSocket,
      'table:status_changed',
    );
    const orderRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        orderType: OrderType.DINE_IN,
        tableId: tableA1Id,
        items: [{ menuItemId: tikkaItemId, quantity: 2 }],
      })
      .expect(201);
    const orderId = (orderRes.body as { data: { id: string } }).data.id;

    const tableEvt = await tableOccupiedPromise;
    expect(tableEvt).toMatchObject({ tableId: tableA1Id, status: TableStatus.OCCUPIED });

    // 6. Send KOT via HTTP -> verify kot:new arrives on TANDOOR room, NOT BAR room
    const kotNewPromise = waitForEvent<{
      kotId: string;
      kotNumber: string;
      stationCode: string | null;
      orderNumber: string;
      tableNumber: string | null;
      items: Array<{ name: string; quantity: number }>;
    }>(tandoorSocket, 'kot:new');

    const kotRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/kot`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({})
      .expect(201);
    const kotId = (kotRes.body as { data: { id: string } }).data.id;

    const kotEvt = await kotNewPromise;
    expect(kotEvt.kotId).toBe(kotId);
    expect(kotEvt.kotNumber).toBe('KOT-0001');
    expect(kotEvt.stationCode).toBe('TANDOOR');
    expect(kotEvt.orderNumber).toBe('ORD-0001');
    expect(kotEvt.tableNumber).toBe('T-01');
    expect(kotEvt.items).toHaveLength(1);
    expect(barReceivedKotNew).toBe(false);

    // 7. KDS bootstrap endpoint returns the active KOT routed to TANDOOR
    const bootstrapRes = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/kitchen/kds?stationCode=TANDOOR`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);
    expect(
      (
        bootstrapRes.body as {
          data: { totalActiveCount: number; activeKots: Array<{ id: string }> };
        }
      ).data.totalActiveCount,
    ).toBe(1);

    // 8. Mark KOT ready -> verify kot:status_changed & order:status_changed broadcast
    const kotStatusPromise = waitForEvent<{ kotId: string; status: string }>(
      tandoorSocket,
      'kot:status_changed',
    );
    const orderStatusPromise = waitForEvent<{ orderId: string; status: string }>(
      tandoorSocket,
      'order:status_changed',
    );

    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kotId}/ready`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);

    expect(await kotStatusPromise).toMatchObject({ kotId, status: KotStatus.READY });
    expect(await orderStatusPromise).toMatchObject({ orderId, status: OrderStatus.READY });

    // 9. Bump KOT -> excluded from KDS bootstrap
    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kotId}/bump`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);

    const postBumpBootstrap = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/kitchen/kds`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);
    expect(
      (postBumpBootstrap.body as { data: { totalActiveCount: number } }).data.totalActiveCount,
    ).toBe(0);

    // 10. Clean leave + disconnect + station CRUD update/delete + Swagger routes
    await new Promise<{ left: boolean }>((resolve) => {
      tandoorSocket.emit('kitchen:leave', { outletId: outletA1Id }, resolve);
    });
    tandoorSocket.close();
    barSocket.close();

    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/kitchen/stations/${tandoorId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Tandoor Updated' })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/outlets/${outletA1Id}/kitchen/stations/${tandoorId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/outlets/{outletId}/kitchen/stations');
    expect(paths).toContain('/api/v1/outlets/{outletId}/kitchen/stations/{id}');
    expect(paths).toContain('/api/v1/outlets/{outletId}/kitchen/kds');
  });
});
