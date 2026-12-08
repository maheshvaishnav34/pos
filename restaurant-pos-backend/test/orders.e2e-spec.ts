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
import { appConfig, type AppConfig } from '../src/config/app.config.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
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

interface MemOrderItem {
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
}

interface MemOrderItemModifier {
  id: string;
  orderItemId: string;
  modifierGroupId: string;
  modifierOptionId: string;
  name: string;
  additionalPrice: Prisma.Decimal;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOrderDiscount {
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
}

interface MemOrderTaxLine {
  id: string;
  orderId: string;
  taxLabel: string;
  taxRate: Prisma.Decimal;
  taxableAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  createdAt: Date;
  updatedAt: Date;
}

interface MemKot {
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
}

class InMemoryOrdersPrisma {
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
    city: string | null;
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
  menuItemVariants: Array<{
    id: string;
    businessId: string;
    menuItemId: string;
    name: string;
    sku: string | null;
    price: Prisma.Decimal;
    isAvailable: boolean;
    status: MenuRecordStatus;
  }> = [];
  modifierGroups: Array<{
    id: string;
    businessId: string;
    name: string;
    isMandatory: boolean;
    minSelections: number;
    maxSelections: number;
    status: MenuRecordStatus;
  }> = [];
  modifierOptions: Array<{
    id: string;
    modifierGroupId: string;
    name: string;
    additionalPrice: Prisma.Decimal;
    maxQuantity: number;
    status: MenuRecordStatus;
  }> = [];
  menuItemModifierGroups: Array<{ menuItemId: string; modifierGroupId: string }> = [];

  outletOrderSequences: Array<{ outletId: string; lastOrderSeq: number; lastKotSeq: number }> = [];
  orders: MemOrder[] = [];
  orderItems: MemOrderItem[] = [];
  orderItemModifiers: MemOrderItemModifier[] = [];
  orderDiscounts: MemOrderDiscount[] = [];
  orderTaxLines: MemOrderTaxLine[] = [];
  kots: MemKot[] = [];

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

  private hydrateOutlet(o: (typeof this.outlets)[number]) {
    const biz = this.businesses.find((b) => b.id === o.businessId)!;
    return {
      ...o,
      settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
      business: {
        ...biz,
        settings: this.businessSettings.find((s) => s.businessId === biz.id) ?? null,
      },
    };
  }

  private hydrateMenuItem(mi: (typeof this.menuItems)[number]) {
    const links = this.menuItemModifierGroups.filter((l) => l.menuItemId === mi.id);
    return {
      ...mi,
      category: this.menuCategories.find((c) => c.id === mi.categoryId) ?? {
        id: mi.categoryId,
        name: 'General',
      },
      variants: this.menuItemVariants.filter((v) => v.menuItemId === mi.id),
      modifierLinks: links.map((link) => {
        const group = this.modifierGroups.find((g) => g.id === link.modifierGroupId)!;
        return {
          ...link,
          modifierGroup: {
            ...group,
            options: this.modifierOptions.filter((opt) => opt.modifierGroupId === group.id),
          },
        };
      }),
    };
  }

  private hydrateOrder(o: MemOrder) {
    const table = o.tableId ? this.tables.find((t) => t.id === o.tableId) : null;
    const outlet = this.outlets.find((out) => out.id === o.outletId);
    const items = this.orderItems
      .filter((i) => i.orderId === o.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({
        ...i,
        modifiers: this.orderItemModifiers.filter((m) => m.orderItemId === i.id),
      }));

    return {
      ...o,
      outlet: outlet ? { name: outlet.name } : undefined,
      table: table
        ? {
            id: table.id,
            tableNumber: table.tableNumber,
            displayName: table.displayName,
            sectionId: table.sectionId,
          }
        : null,
      items,
      discounts: this.orderDiscounts.filter((d) => d.orderId === o.id),
      taxLines: this.orderTaxLines.filter((t) => t.orderId === o.id),
      kots: this.kots.filter((k) => k.orderId === o.id),
    };
  }

  private hydrateKot(k: MemKot) {
    const order = this.orders.find((o) => o.id === k.orderId)!;
    const table = order.tableId ? this.tables.find((t) => t.id === order.tableId) : null;
    const items = this.orderItems
      .filter((i) => i.kotId === k.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({
        ...i,
        modifiers: this.orderItemModifiers.filter((m) => m.orderItemId === i.id),
      }));

    return {
      ...k,
      order: {
        id: order.id,
        businessId: order.businessId,
        outletId: order.outletId,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        status: order.status,
        tableId: order.tableId,
        table: table ? { tableNumber: table.tableNumber } : null,
      },
      items,
    };
  }

  asPrismaService() {
    const tx = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      business: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const b = this.businesses.find((x) => x.id === where.id);
          return Promise.resolve(
            b
              ? {
                  ...b,
                  settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
                }
              : null,
          );
        },
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) =>
          Promise.resolve(
            this.businesses
              .filter((b) => !where?.id?.in || where.id.in.includes(b.id))
              .map((b) => ({
                ...b,
                settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
              })),
          ),
      },
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const o = this.outlets.find((x) => x.id === where.id);
          return Promise.resolve(o ? this.hydrateOutlet(o) : null);
        },
        findMany: ({ where }: { where?: { businessId?: string } } = {}) =>
          Promise.resolve(
            this.outlets
              .filter((o) => !where?.businessId || o.businessId === where.businessId)
              .map((o) => this.hydrateOutlet(o)),
          ),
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
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) =>
          Promise.resolve(
            this.tables.find(
              (t) =>
                (!where?.id || t.id === where.id) &&
                (!where?.outletId || t.outletId === where.outletId),
            ) ?? null,
          ),
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.tables.find((t) => t.id === where.id) ?? null),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const tbl = this.tables.find((t) => t.id === where.id)!;
          Object.assign(tbl, data);
          return Promise.resolve(tbl);
        },
      },
      menuChannel: {
        findFirst: () => Promise.resolve(null),
      },
      menuItem: {
        findFirst: ({ where }: { where?: { id?: string; businessId?: string } } = {}) => {
          const mi = this.menuItems.find(
            (m) =>
              (!where?.id || m.id === where.id) &&
              (!where?.businessId || m.businessId === where.businessId),
          );
          return Promise.resolve(mi ? this.hydrateMenuItem(mi) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const mi = this.menuItems.find((m) => m.id === where.id);
          return Promise.resolve(mi ? this.hydrateMenuItem(mi) : null);
        },
      },
      menuItemVariant: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.menuItemVariants.find((v) => v.id === where.id) ?? null),
      },
      outletMenuItem: {
        findUnique: () => Promise.resolve(null),
      },
      menuAvailability: {
        findFirst: () => Promise.resolve(null),
      },
      menuPrice: {
        findMany: () => Promise.resolve([]),
      },
      menuChannelItem: {
        findUnique: () => Promise.resolve(null),
      },
      menuSchedule: {
        findMany: () => Promise.resolve([]),
      },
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
            if (update.lastOrderSeq?.increment) {
              seq.lastOrderSeq += update.lastOrderSeq.increment;
            }
            if (update.lastKotSeq?.increment) {
              seq.lastKotSeq += update.lastKotSeq.increment;
            }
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
            channelId: (data.channelId as string | null) ?? null,
            guestName: (data.guestName as string | null) ?? null,
            guestPhone: (data.guestPhone as string | null) ?? null,
            guestCount: (data.guestCount as number | null) ?? null,
            deliveryAddress: (data.deliveryAddress as Prisma.JsonValue | null) ?? null,
            deliveryFee: new Prisma.Decimal((data.deliveryFee as string | Prisma.Decimal) ?? '0'),
            aggregatorOrderId: (data.aggregatorOrderId as string | null) ?? null,
            aggregatorPlatform: (data.aggregatorPlatform as string | null) ?? null,
            subtotal: new Prisma.Decimal((data.subtotal as string | Prisma.Decimal) ?? '0'),
            discountAmount: new Prisma.Decimal(
              (data.discountAmount as string | Prisma.Decimal) ?? '0',
            ),
            taxAmount: new Prisma.Decimal((data.taxAmount as string | Prisma.Decimal) ?? '0'),
            serviceCharge: new Prisma.Decimal(
              (data.serviceCharge as string | Prisma.Decimal) ?? '0',
            ),
            roundingAmount: new Prisma.Decimal(
              (data.roundingAmount as string | Prisma.Decimal) ?? '0',
            ),
            totalAmount: new Prisma.Decimal((data.totalAmount as string | Prisma.Decimal) ?? '0'),
            paidAmount: new Prisma.Decimal((data.paidAmount as string | Prisma.Decimal) ?? '0'),
            balanceDue: new Prisma.Decimal((data.balanceDue as string | Prisma.Decimal) ?? '0'),
            notes: (data.notes as string | null) ?? null,
            internalNotes: (data.internalNotes as string | null) ?? null,
            confirmedAt: null,
            preparedAt: null,
            servedAt: null,
            completedAt: null,
            cancelledAt: null,
            cancelReason: null,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            assignedCaptainId: (data.assignedCaptainId as string | null) ?? null,
            cashierId: (data.cashierId as string | null) ?? null,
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
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) => {
          const found = this.orders.find(
            (o) =>
              (!where?.id || o.id === where.id) &&
              (!where?.outletId || o.outletId === where.outletId),
          );
          return Promise.resolve(found ? this.hydrateOrder(found) : null);
        },
        findMany: ({
          where,
          skip,
          take,
        }: {
          where?: {
            outletId?: string | { in?: string[] };
            businessId?: { in?: string[] };
            status?: OrderStatus;
            orderType?: OrderType;
          };
          skip?: number;
          take?: number;
        } = {}) => {
          const list = this.orders.filter((o) => {
            if (typeof where?.outletId === 'string' && o.outletId !== where.outletId) return false;
            if (
              typeof where?.outletId === 'object' &&
              where.outletId?.in &&
              !where.outletId.in.includes(o.outletId)
            )
              return false;
            if (where?.businessId?.in && !where.businessId.in.includes(o.businessId)) return false;
            if (where?.status && o.status !== where.status) return false;
            if (where?.orderType && o.orderType !== where.orderType) return false;
            return true;
          });
          const sliced =
            skip !== undefined || take !== undefined
              ? list.slice(skip ?? 0, (skip ?? 0) + (take ?? 20))
              : list;
          return Promise.resolve(sliced.map((o) => this.hydrateOrder(o)));
        },
        count: ({
          where,
        }: {
          where?: {
            outletId?: string;
            tableId?: string;
            id?: { not?: string };
            status?: { in?: OrderStatus[] };
          };
        } = {}) =>
          Promise.resolve(
            this.orders.filter((o) => {
              if (where?.outletId && o.outletId !== where.outletId) return false;
              if (where?.tableId && o.tableId !== where.tableId) return false;
              if (where?.id?.not && o.id === where.id.not) return false;
              if (where?.status?.in && !where.status.in.includes(o.status)) return false;
              return true;
            }).length,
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
          const itemId = randomUUID();
          const item: MemOrderItem = {
            id: itemId,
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
            discountAmount: new Prisma.Decimal(
              (data.discountAmount as string | Prisma.Decimal) ?? '0',
            ),
            lineTotal: new Prisma.Decimal(data.lineTotal as string | Prisma.Decimal),
            status: (data.status as OrderItemStatus) ?? OrderItemStatus.PENDING,
            kotId: (data.kotId as string | null) ?? null,
            notes: (data.notes as string | null) ?? null,
            sortOrder: Number(data.sortOrder ?? 0),
            createdAt: now,
            updatedAt: now,
          };
          this.orderItems.push(item);
          const nestedMods = (
            data.modifiers as { create?: Array<Record<string, unknown>> } | undefined
          )?.create;
          if (nestedMods) {
            for (const m of nestedMods) {
              this.orderItemModifiers.push({
                id: randomUUID(),
                orderItemId: itemId,
                modifierGroupId: String(m.modifierGroupId),
                modifierOptionId: String(m.modifierOptionId),
                name: String(m.name),
                additionalPrice: new Prisma.Decimal(m.additionalPrice as string | Prisma.Decimal),
                quantity: Number(m.quantity ?? 1),
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return Promise.resolve({
            ...item,
            modifiers: this.orderItemModifiers.filter((m) => m.orderItemId === itemId),
          });
        },
        findMany: () =>
          Promise.resolve(
            this.orderItems.map((i) => ({
              ...i,
              menuItem: this.hydrateMenuItem(this.menuItems.find((m) => m.id === i.menuItemId)!),
            })),
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const item = this.orderItems.find((i) => i.id === where.id)!;
          Object.assign(item, data, { updatedAt: new Date() });
          return Promise.resolve(item);
        },
        updateMany: ({
          where,
          data,
        }: {
          where?: {
            orderId?: string;
            kotId?: string;
            id?: { in?: string[] };
            status?: { in?: OrderItemStatus[]; not?: OrderItemStatus };
          };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const item of this.orderItems) {
            if (where?.orderId && item.orderId !== where.orderId) continue;
            if (where?.kotId && item.kotId !== where.kotId) continue;
            if (where?.id?.in && !where.id.in.includes(item.id)) continue;
            if (where?.status?.in && !where.status.in.includes(item.status)) continue;
            if (where?.status?.not && item.status === where.status.not) continue;
            Object.assign(item, data, { updatedAt: new Date() });
            count++;
          }
          return Promise.resolve({ count });
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.orderItems.findIndex((i) => i.id === where.id);
          const [removed] = this.orderItems.splice(idx, 1);
          this.orderItemModifiers = this.orderItemModifiers.filter(
            (m) => m.orderItemId !== where.id,
          );
          return Promise.resolve(removed);
        },
      },
      orderItemModifier: {
        deleteMany: ({ where }: { where: { orderItemId: string } }) => {
          this.orderItemModifiers = this.orderItemModifiers.filter(
            (m) => m.orderItemId !== where.orderItemId,
          );
          return Promise.resolve({ count: 0 });
        },
        createMany: ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const m of data) {
            this.orderItemModifiers.push({
              id: randomUUID(),
              orderItemId: String(m.orderItemId),
              modifierGroupId: String(m.modifierGroupId),
              modifierOptionId: String(m.modifierOptionId),
              name: String(m.name),
              additionalPrice: new Prisma.Decimal(m.additionalPrice as string | Prisma.Decimal),
              quantity: Number(m.quantity ?? 1),
              createdAt: now,
              updatedAt: now,
            });
          }
          return Promise.resolve({ count: data.length });
        },
      },
      orderDiscount: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const d: MemOrderDiscount = {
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
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const d = this.orderDiscounts.find((x) => x.id === where.id)!;
          Object.assign(d, data, { updatedAt: new Date() });
          return Promise.resolve(d);
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.orderDiscounts.findIndex((x) => x.id === where.id);
          const [removed] = this.orderDiscounts.splice(idx, 1);
          return Promise.resolve(removed);
        },
        deleteMany: ({ where }: { where: { orderId: string; targetItemId?: string } }) => {
          this.orderDiscounts = this.orderDiscounts.filter(
            (d) =>
              !(
                d.orderId === where.orderId &&
                (!where.targetItemId || d.targetItemId === where.targetItemId)
              ),
          );
          return Promise.resolve({ count: 0 });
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
              updatedAt: now,
            });
          }
          return Promise.resolve({ count: data.length });
        },
      },
      kot: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const k: MemKot = {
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
            refiredFromKotId: (data.refiredFromKotId as string | null) ?? null,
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
            status?: KotStatus | { not?: KotStatus };
            stationCode?: string;
          };
        } = {}) => {
          const list = this.kots.filter((k) => {
            if (where?.outletId && k.outletId !== where.outletId) return false;
            if (where?.orderId && k.orderId !== where.orderId) return false;
            if (where?.stationCode && k.stationCode !== where.stationCode) return false;
            if (typeof where?.status === 'string' && k.status !== where.status) return false;
            if (
              typeof where?.status === 'object' &&
              where.status?.not &&
              k.status === where.status.not
            )
              return false;
            return true;
          });
          return Promise.resolve(list.map((k) => this.hydrateKot(k)));
        },
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.kots.filter((k) => !where?.outletId || k.outletId === where.outletId).length,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const k = this.kots.find((x) => x.id === where.id)!;
          Object.assign(k, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateKot(k));
        },
        updateMany: ({
          where,
          data,
        }: {
          where?: { orderId?: string; status?: { in?: KotStatus[] } };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const k of this.kots) {
            if (where?.orderId && k.orderId !== where.orderId) continue;
            if (where?.status?.in && !where.status.in.includes(k.status)) continue;
            Object.assign(k, data, { updatedAt: new Date() });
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

describe('Order Management & KOT APIs (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryOrdersPrisma;

  const businessAId = '11100000-0000-4000-8000-000000000021';
  const businessBId = '11100000-0000-4000-8000-000000000022';
  const outletA1Id = '22200000-0000-4000-8000-000000000021';
  const sectionA1Id = '33300000-0000-4000-8000-000000000021';
  const tableA1Id = '44400000-0000-4000-8000-000000000021';
  const tableA2Id = '44400000-0000-4000-8000-000000000022';
  const categoryId = '55500000-0000-4000-8000-000000000021';
  const paneerItemId = '66600000-0000-4000-8000-000000000021';
  const modGroupId = '77700000-0000-4000-8000-000000000021';
  const extraCheeseOptId = '77800000-0000-4000-8000-000000000021';

  const managerA1Id = '88800000-0000-4000-8000-000000000021';
  const cashierA1Id = '88800000-0000-4000-8000-000000000022';
  const waiterA1Id = '88800000-0000-4000-8000-000000000023';
  const chefA1Id = '88800000-0000-4000-8000-000000000024';
  const ownerBId = '88800000-0000-4000-8000-000000000025';

  let managerToken: string;
  let cashierToken: string;
  let waiterToken: string;
  let chefToken: string;
  let otherOwnerToken: string;

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'TestPass@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryOrdersPrisma();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        code: 'SPICE_ORD',
        status: BusinessStatus.ACTIVE,
        isActive: true,
      },
      {
        id: businessBId,
        name: 'Ocean Bistro Group',
        code: 'OCEAN_ORD',
        status: BusinessStatus.ACTIVE,
        isActive: true,
      },
    );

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
      city: 'Bengaluru',
      timezone: 'Asia/Kolkata',
      status: OutletStatus.ACTIVE,
      isActive: true,
    });

    store.outletSettings.push({
      outletId: outletA1Id,
      timezone: 'Asia/Kolkata',
      operationalStatus: OutletOperationalStatus.OPEN,
      preferences: {
        taxMode: 'EXCLUSIVE',
        defaultTaxRate: 5,
        discountLimit: 10,
      },
    });

    store.floorSections.push({
      id: sectionA1Id,
      outletId: outletA1Id,
      name: 'Main Hall',
      sortOrder: 0,
      isActive: true,
    });

    store.tables.push(
      {
        id: tableA1Id,
        outletId: outletA1Id,
        sectionId: sectionA1Id,
        tableNumber: 'T-01',
        displayName: 'Table 1',
        capacity: 4,
        minCapacity: 1,
        status: TableStatus.AVAILABLE,
        isActive: true,
      },
      {
        id: tableA2Id,
        outletId: outletA1Id,
        sectionId: sectionA1Id,
        tableNumber: 'T-02',
        displayName: 'Table 2',
        capacity: 4,
        minCapacity: 1,
        status: TableStatus.AVAILABLE,
        isActive: true,
      },
    );

    store.menuCategories.push({
      id: categoryId,
      businessId: businessAId,
      name: 'Starters',
    });

    store.menuItems.push({
      id: paneerItemId,
      businessId: businessAId,
      categoryId,
      name: 'Paneer Tikka',
      sku: 'PNR-101',
      itemType: MenuItemType.VEG,
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: 'GST_5',
      status: MenuRecordStatus.ACTIVE,
    });

    store.modifierGroups.push({
      id: modGroupId,
      businessId: businessAId,
      name: 'Add-ons',
      isMandatory: false,
      minSelections: 0,
      maxSelections: 2,
      status: MenuRecordStatus.ACTIVE,
    });

    store.modifierOptions.push({
      id: extraCheeseOptId,
      modifierGroupId: modGroupId,
      name: 'Extra Mint Dip',
      additionalPrice: new Prisma.Decimal('50.00'),
      maxQuantity: 2,
      status: MenuRecordStatus.ACTIVE,
    });

    store.menuItemModifierGroups.push({
      menuItemId: paneerItemId,
      modifierGroupId: modGroupId,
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
        name: 'Manager A1',
        email: 'mgra1@ord.test',
        username: 'mgra1',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierA1Id,
        name: 'Cashier A1',
        email: 'casha1@ord.test',
        username: 'casha1',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: waiterA1Id,
        name: 'Waiter A1',
        email: 'waitera1@ord.test',
        username: 'waitera1',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: chefA1Id,
        name: 'Head Chef A1',
        email: 'chefa1@ord.test',
        username: 'chefa1',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: ownerBId,
        name: 'Owner B',
        email: 'ownerb@ord.test',
        username: 'ownerb',
        phone: null,
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );

    store.businessUsers.push(
      { userId: managerA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: cashierA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: waiterA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: chefA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: ownerBId, businessId: businessBId, isOwner: true, isActive: true },
    );

    store.userOutletAccess.push(
      { userId: managerA1Id, outletId: outletA1Id, isActive: true },
      { userId: cashierA1Id, outletId: outletA1Id, isActive: true },
      { userId: waiterA1Id, outletId: outletA1Id, isActive: true },
      { userId: chefA1Id, outletId: outletA1Id, isActive: true },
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
      {
        userId: waiterA1Id,
        roleId: roleIdByCode.get('WAITER')!,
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
        userId: ownerBId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessBId,
        outletId: null,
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
    await expressApp.init();

    app = expressApp;
    managerToken = await loginAs('mgra1', '10.60.0.1');
    cashierToken = await loginAs('casha1', '10.60.0.2');
    waiterToken = await loginAs('waitera1', '10.60.0.3');
    chefToken = await loginAs('chefa1', '10.60.0.4');
    otherOwnerToken = await loginAs('ownerb', '10.60.0.5');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('executes full dine-in order & KOT lifecycle, price snapshot, COMPLETED add-item 400 guard, discount limit 403 guard, and refire', async () => {
    // 1. Waiter opens DINE_IN order on table T-01 -> ORD-0001
    const createRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        orderType: OrderType.DINE_IN,
        tableId: tableA1Id,
        guestName: 'Vikram Singh',
        guestCount: 2,
      })
      .expect(201);

    const orderId = (
      createRes.body as { data: { id: string; orderNumber: string; status: string } }
    ).data.id;
    expect((createRes.body as { data: { orderNumber: string } }).data.orderNumber).toBe('ORD-0001');
    expect((createRes.body as { data: { status: string } }).data.status).toBe(OrderStatus.DRAFT);
    expect(store.tables.find((t) => t.id === tableA1Id)?.status).toBe(TableStatus.OCCUPIED);

    // 2. Waiter adds menu item with modifier: (200 + 50) * 2 = 500.00 + 5% GST = 525.00
    const addRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/items`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        menuItemId: paneerItemId,
        quantity: 2,
        modifiers: [{ modifierOptionId: extraCheeseOptId, quantity: 1 }],
      })
      .expect(201);

    const addedOrder = (
      addRes.body as {
        data: {
          subtotal: string;
          taxAmount: string;
          totalAmount: string;
          items: Array<{ id: string; unitPrice: string }>;
          taxLines: Array<{ taxLabel: string; taxAmount: string }>;
        };
      }
    ).data;
    expect(addedOrder.subtotal).toBe('500.00');
    expect(addedOrder.taxAmount).toBe('25.00');
    expect(addedOrder.totalAmount).toBe('525.00');
    expect(addedOrder.taxLines).toHaveLength(2);
    const orderItemId = addedOrder.items[0].id;

    // 3. Mutate menu catalog basePrice afterwards -> confirmed/snapshotted item must keep original price
    store.menuItems[0].basePrice = new Prisma.Decimal('999.00');

    // 4. Confirm order (DRAFT -> CONFIRMED)
    const confirmRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(200);
    expect((confirmRes.body as { data: { status: string; subtotal: string } }).data.status).toBe(
      OrderStatus.CONFIRMED,
    );
    expect((confirmRes.body as { data: { subtotal: string } }).data.subtotal).toBe('500.00');

    // 5. Chef sends KOT -> KOT-0001
    const sendKotRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/kot`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ stationCode: 'TANDOOR' })
      .expect(201);
    const kotId = (sendKotRes.body as { data: { id: string; kotNumber: string } }).data.id;
    expect((sendKotRes.body as { data: { kotNumber: string } }).data.kotNumber).toBe('KOT-0001');

    // Sent item is now locked and cannot be deleted
    await request(app.getHttpServer())
      .delete(`/api/v1/orders/${orderId}/items/${orderItemId}`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(400);

    // 6. Accept KOT -> Prepare KOT -> Mark KOT Ready -> Order auto-transitions to READY
    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kotId}/accept`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kotId}/prepare`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kotId}/ready`)
      .set('Authorization', `Bearer ${chefToken}`)
      .expect(200);

    const readyCheck = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/orders/${orderId}`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(200);
    expect((readyCheck.body as { data: { status: string } }).data.status).toBe(OrderStatus.READY);

    // 7. Serve order -> Complete order -> Table A1 becomes CLEANING
    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${orderId}/serve`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(200);

    const completeRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${orderId}/complete`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect((completeRes.body as { data: { status: string } }).data.status).toBe(
      OrderStatus.COMPLETED,
    );
    expect(store.tables.find((t) => t.id === tableA1Id)?.status).toBe(TableStatus.CLEANING);

    // 8. Attempt to add item to COMPLETED order -> expect 400
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/items`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ menuItemId: paneerItemId, quantity: 1 })
      .expect(400);

    // Reset item price cleanly for second order discount & KOT reject/refire test
    store.menuItems[0].basePrice = new Prisma.Decimal('200.00');

    const secondOrderRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        orderType: OrderType.TAKEAWAY,
        items: [{ menuItemId: paneerItemId, quantity: 2 }],
      })
      .expect(201);
    const secondOrderId = (
      secondOrderRes.body as { data: { id: string; orderNumber: string; totalAmount: string } }
    ).data.id;
    expect((secondOrderRes.body as { data: { orderNumber: string } }).data.orderNumber).toBe(
      'ORD-0002',
    );
    // 200 * 2 = 400.00 + 5% = 420.00
    expect((secondOrderRes.body as { data: { totalAmount: string } }).data.totalAmount).toBe(
      '420.00',
    );

    // 9. Cashier tries 25% discount (exceeds 10% limit) without manager approval -> expect 403
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${secondOrderId}/discounts`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        discountType: DiscountType.PERCENTAGE,
        value: '25.00',
        label: 'Unauthorized 25% Discount',
      })
      .expect(403);

    // 10. Cashier applies 25% discount WITH manager approval -> 201, total recalculated (400 - 100 = 300 + 15 = 315.00)
    const approvedDiscRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${secondOrderId}/discounts`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        discountType: DiscountType.PERCENTAGE,
        value: '25.00',
        label: 'Manager VIP Comp',
        approvedById: managerA1Id,
        approvalReason: 'VIP guest',
      })
      .expect(201);
    expect(
      (
        approvedDiscRes.body as {
          data: {
            discountAmount: string;
            totalAmount: string;
            discounts: Array<{ approvedById: string }>;
          };
        }
      ).data,
    ).toMatchObject({
      discountAmount: '100.00',
      totalAmount: '315.00',
    });
    expect(
      (approvedDiscRes.body as { data: { discounts: Array<{ approvedById: string }> } }).data
        .discounts[0].approvedById,
    ).toBe(managerA1Id);

    // 11. KOT reject -> refire flow on second order
    const kot2Res = await request(app.getHttpServer())
      .post(`/api/v1/orders/${secondOrderId}/kot`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ stationCode: 'GRILL' })
      .expect(201);
    const kot2Id = (kot2Res.body as { data: { id: string } }).data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/kots/${kot2Id}/reject`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ reason: 'Tandoor burner maintenance' })
      .expect(200);

    const refireRes = await request(app.getHttpServer())
      .post(`/api/v1/kots/${kot2Id}/refire`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ stationCode: 'PANTRY' })
      .expect(201);
    expect(
      (refireRes.body as { data: { kotNumber: string; refiredFromKotId: string } }).data,
    ).toMatchObject({
      kotNumber: 'KOT-0003',
      refiredFromKotId: kot2Id,
    });

    // 12. Waiter cannot void (403); cross-business owner cannot view outlet orders (403); Manager can void
    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${secondOrderId}/void`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ reason: 'Not authorized' })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/orders`)
      .set('Authorization', `Bearer ${otherOwnerToken}`)
      .expect(403);

    const voidRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/orders/${secondOrderId}/void`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ reason: 'Test void audit' })
      .expect(200);
    expect((voidRes.body as { data: { status: string } }).data.status).toBe(OrderStatus.VOIDED);

    // 13. Dashboard summary reads live Order data automatically (1 completed non-voided order = 525.00)
    const todayUtc = new Date().toISOString().slice(0, 10);
    const dashRes = await request(app.getHttpServer())
      .get(`/api/v1/dashboard/summary?startDate=${todayUtc}&endDate=${todayUtc}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    const dashMetrics = (
      dashRes.body as {
        data: {
          metrics: { totalSales: number; totalOrders: number; completedOrders: number };
          dependencies: Array<{ module: string; status: string }>;
        };
      }
    ).data;
    expect(dashMetrics.dependencies.find((d) => d.module === 'orders')?.status).toBe('READY');
    expect(dashMetrics.metrics.totalSales).toBe(525);
    expect(dashMetrics.metrics.completedOrders).toBe(1);

    // 14. Swagger documents Step 7 routes cleanly
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/outlets/{outletId}/orders');
    expect(paths).toContain('/api/v1/orders/{orderId}/items');
    expect(paths).toContain('/api/v1/orders/{orderId}/discounts');
    expect(paths).toContain('/api/v1/orders/{orderId}/kot');
    expect(paths).toContain('/api/v1/outlets/{outletId}/kots');
    expect(paths).toContain('/api/v1/kots/{kotId}/ready');
    expect(paths).toContain('/api/v1/kots/{kotId}/refire');
  });
});
