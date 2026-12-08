/* eslint-disable @typescript-eslint/require-await */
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
  GrnStatus,
  IngredientUnit,
  MenuItemType,
  MenuRecordStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  Prisma,
  PurchaseOrderStatus,
  QualityStatus,
  RoleScope,
  StockAlertType,
  StockMovementType,
  TaxMode,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { StockDeductionService } from '../src/modules/inventory/stock/stock-deduction.service.js';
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

class InMemoryInventoryPrisma {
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
  auditLogs: Array<Record<string, unknown>> = [];

  menuItems: Array<{
    id: string;
    businessId: string;
    categoryId: string;
    name: string;
    itemType: MenuItemType;
    basePrice: Prisma.Decimal;
    status: MenuRecordStatus;
  }> = [];

  orders: Array<{
    id: string;
    outletId: string;
    businessId: string;
    orderNumber: string;
    orderType: OrderType;
    status: OrderStatus;
    taxMode: TaxMode;
    totalAmount: Prisma.Decimal;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  orderItems: Array<{
    id: string;
    orderId: string;
    menuItemId: string;
    quantity: number;
    status: OrderItemStatus;
  }> = [];

  ingredients: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    description: string | null;
    unit: IngredientUnit;
    categoryCode: string | null;
    reorderLevel: Prisma.Decimal;
    reorderQty: Prisma.Decimal;
    standardCost: Prisma.Decimal;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  recipeIngredients: Array<{
    id: string;
    menuItemId: string;
    ingredientId: string;
    quantity: Prisma.Decimal;
    unit: IngredientUnit;
    yieldPercent: Prisma.Decimal;
    wastagePercent: Prisma.Decimal;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  stockLedger: Array<{
    id: string;
    outletId: string;
    ingredientId: string;
    movementType: StockMovementType;
    qty: Prisma.Decimal;
    unitCost: Prisma.Decimal;
    totalCost: Prisma.Decimal;
    batchNumber: string | null;
    expiryDate: Date | null;
    referenceType: string | null;
    referenceId: string | null;
    notes: string | null;
    performedById: string | null;
    performedAt: Date;
    createdAt: Date;
  }> = [];

  stockBalances: Array<{
    id: string;
    outletId: string;
    ingredientId: string;
    currentQty: Prisma.Decimal;
    avgCost: Prisma.Decimal;
    updatedAt: Date;
  }> = [];

  suppliers: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    contactName: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    gstin: string | null;
    paymentTerms: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  purchaseOrders: Array<{
    id: string;
    outletId: string;
    businessId: string;
    supplierId: string;
    poNumber: string;
    status: PurchaseOrderStatus;
    expectedDate: Date | null;
    notes: string | null;
    totalAmount: Prisma.Decimal;
    createdById: string | null;
    approvedById: string | null;
    approvedAt: Date | null;
    cancelReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  purchaseOrderItems: Array<{
    id: string;
    purchaseOrderId: string;
    ingredientId: string;
    orderedQty: Prisma.Decimal;
    unit: IngredientUnit;
    unitCost: Prisma.Decimal;
    totalCost: Prisma.Decimal;
    receivedQty: Prisma.Decimal;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  goodsReceipts: Array<{
    id: string;
    outletId: string;
    purchaseOrderId: string;
    grnNumber: string;
    status: GrnStatus;
    receivedById: string | null;
    receivedAt: Date;
    notes: string | null;
    discrepancyNote: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  grnItems: Array<{
    id: string;
    goodsReceiptId: string;
    purchaseOrderItemId: string;
    ingredientId: string;
    receivedQty: Prisma.Decimal;
    unit: IngredientUnit;
    unitCost: Prisma.Decimal;
    totalCost: Prisma.Decimal;
    batchNumber: string | null;
    expiryDate: Date | null;
    qualityStatus: QualityStatus;
    rejectionReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  stockAlerts: Array<{
    id: string;
    outletId: string;
    ingredientId: string;
    alertType: StockAlertType;
    currentQty: Prisma.Decimal;
    thresholdQty: Prisma.Decimal;
    isAcknowledged: boolean;
    acknowledgedById: string | null;
    acknowledgedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  asPrismaService(): PrismaService {
    const prismaObj = {
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(prismaObj),
      auditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const entry = { id: randomUUID(), createdAt: new Date(), ...data };
          this.auditLogs.push(entry);
          return entry;
        },
      },
      business: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          this.businesses.find((b) => b.id === where.id) ?? null,
      },
      outlet: {
        findUnique: async ({ where }: { where: { id: string } }) => {
          const outlet = this.outlets.find((o) => o.id === where.id) ?? null;
          if (!outlet) return null;
          return {
            ...outlet,
            settings: this.outletSettings.find((s) => s.outletId === outlet.id) ?? null,
          };
        },
      },
      user: {
        findFirst: async ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; username?: string }>; id?: string };
        }) => {
          const user = this.users.find((u) => {
            if (where.id && u.id !== where.id) return false;
            if (where.OR) {
              return where.OR.some(
                (c) =>
                  (c.email && u.email === c.email) || (c.username && u.username === c.username),
              );
            }
            return true;
          });
          if (!user) return null;
          return this.hydrateUser(user);
        },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const user = this.users.find((u) => u.id === where.id);
          return user ? this.hydrateUser(user) : null;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<InMemoryInventoryPrisma['users'][number]>;
        }) => {
          const user = this.users.find((u) => u.id === where.id);
          if (!user) throw new Error('User not found');
          Object.assign(user, data);
          return user;
        },
      },
      refreshToken: {
        create: async ({
          data,
        }: {
          data: Omit<
            InMemoryInventoryPrisma['refreshTokens'][number],
            'id' | 'createdAt' | 'revokedAt' | 'replacedByTokenId'
          >;
        }) => {
          const token = {
            id: randomUUID(),
            createdAt: new Date(),
            revokedAt: null,
            replacedByTokenId: null,
            ...data,
          };
          this.refreshTokens.push(token);
          return token;
        },
      },
      menuItem: {
        findFirst: async ({ where }: { where: { id?: string; businessId?: string } }) =>
          this.menuItems.find(
            (m) =>
              (!where.id || m.id === where.id) &&
              (!where.businessId || m.businessId === where.businessId),
          ) ?? null,
      },
      order: {
        findUnique: async ({ where }: { where: { id: string } }) => {
          const order = this.orders.find((o) => o.id === where.id);
          if (!order) return null;
          return {
            ...order,
            items: this.orderItems.filter((oi) => oi.orderId === order.id),
          };
        },
      },
      ingredient: {
        findFirst: async ({
          where,
        }: {
          where: { id?: string; businessId?: string; code?: string; isActive?: boolean };
        }) =>
          this.ingredients.find(
            (i) =>
              (!where.id || i.id === where.id) &&
              (!where.businessId || i.businessId === where.businessId) &&
              (!where.code || i.code === where.code) &&
              (where.isActive === undefined || i.isActive === where.isActive),
          ) ?? null,
        findUnique: async ({ where }: { where: { id: string } }) =>
          this.ingredients.find((i) => i.id === where.id) ?? null,
        findMany: async ({ where }: { where: { businessId?: string } }) =>
          this.ingredients.filter((i) => !where.businessId || i.businessId === where.businessId),
        count: async ({ where }: { where: { businessId?: string } }) =>
          this.ingredients.filter((i) => !where.businessId || i.businessId === where.businessId)
            .length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            businessId: data.businessId as string,
            name: data.name as string,
            code: data.code as string,
            description: (data.description as string | undefined) ?? null,
            unit: data.unit as IngredientUnit,
            categoryCode: (data.categoryCode as string | undefined) ?? null,
            reorderLevel: (data.reorderLevel as Prisma.Decimal) ?? new Prisma.Decimal('0'),
            reorderQty: (data.reorderQty as Prisma.Decimal) ?? new Prisma.Decimal('0'),
            standardCost: (data.standardCost as Prisma.Decimal) ?? new Prisma.Decimal('0'),
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          this.ingredients.push(row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = this.ingredients.find((i) => i.id === where.id);
          if (!row) throw new Error('Ingredient not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
      },
      recipeIngredient: {
        findMany: async ({ where }: { where: { menuItemId?: string | { in: string[] } } }) => {
          const list = this.recipeIngredients.filter((ri) => {
            if (!where.menuItemId) return true;
            if (typeof where.menuItemId === 'string') return ri.menuItemId === where.menuItemId;
            return where.menuItemId.in.includes(ri.menuItemId);
          });
          return list.map((ri) => ({
            ...ri,
            ingredient: this.ingredients.find((i) => i.id === ri.ingredientId),
          }));
        },
        deleteMany: async ({ where }: { where: { menuItemId: string } }) => {
          const before = this.recipeIngredients.length;
          this.recipeIngredients = this.recipeIngredients.filter(
            (ri) => ri.menuItemId !== where.menuItemId,
          );
          return { count: before - this.recipeIngredients.length };
        },
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const d of data) {
            this.recipeIngredients.push({
              id: randomUUID(),
              menuItemId: d.menuItemId as string,
              ingredientId: d.ingredientId as string,
              quantity: d.quantity as Prisma.Decimal,
              unit: d.unit as IngredientUnit,
              yieldPercent: d.yieldPercent as Prisma.Decimal,
              wastagePercent: d.wastagePercent as Prisma.Decimal,
              notes: (d.notes as string | null) ?? null,
              createdAt: now,
              updatedAt: now,
            });
          }
          return { count: data.length };
        },
      },
      stockLedger: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            outletId: data.outletId as string,
            ingredientId: data.ingredientId as string,
            movementType: data.movementType as StockMovementType,
            qty: data.qty as Prisma.Decimal,
            unitCost: (data.unitCost as Prisma.Decimal) ?? new Prisma.Decimal('0'),
            totalCost: (data.totalCost as Prisma.Decimal) ?? new Prisma.Decimal('0'),
            batchNumber: (data.batchNumber as string | null) ?? null,
            expiryDate: (data.expiryDate as Date | null) ?? null,
            referenceType: (data.referenceType as string | null) ?? null,
            referenceId: (data.referenceId as string | null) ?? null,
            notes: (data.notes as string | null) ?? null,
            performedById: (data.performedById as string | null) ?? null,
            performedAt: now,
            createdAt: now,
          };
          this.stockLedger.push(row);
          return row;
        },
        findMany: async ({
          where,
        }: {
          where: { outletId?: string; ingredientId?: string; movementType?: StockMovementType };
        }) =>
          this.stockLedger
            .filter(
              (l) =>
                (!where.outletId || l.outletId === where.outletId) &&
                (!where.ingredientId || l.ingredientId === where.ingredientId) &&
                (!where.movementType || l.movementType === where.movementType),
            )
            .map((l) => ({
              ...l,
              ingredient: this.ingredients.find((i) => i.id === l.ingredientId),
              performedBy: this.users.find((u) => u.id === l.performedById) ?? null,
            })),
        count: async ({
          where,
        }: {
          where: { outletId?: string; ingredientId?: string; movementType?: StockMovementType };
        }) =>
          this.stockLedger.filter(
            (l) =>
              (!where.outletId || l.outletId === where.outletId) &&
              (!where.ingredientId || l.ingredientId === where.ingredientId) &&
              (!where.movementType || l.movementType === where.movementType),
          ).length,
      },
      stockBalance: {
        findUnique: async ({
          where,
        }: {
          where: { outletId_ingredientId: { outletId: string; ingredientId: string } };
        }) =>
          this.stockBalances.find(
            (b) =>
              b.outletId === where.outletId_ingredientId.outletId &&
              b.ingredientId === where.outletId_ingredientId.ingredientId,
          ) ?? null,
        findMany: async ({ where }: { where: { outletId: string } }) =>
          this.stockBalances
            .filter((b) => b.outletId === where.outletId)
            .map((b) => ({
              ...b,
              ingredient: this.ingredients.find((i) => i.id === b.ingredientId),
            })),
        count: async ({ where }: { where: { outletId: string } }) =>
          this.stockBalances.filter((b) => b.outletId === where.outletId).length,
        create: async ({
          data,
        }: {
          data: {
            outletId: string;
            ingredientId: string;
            currentQty: Prisma.Decimal;
            avgCost: Prisma.Decimal;
          };
        }) => {
          const row = {
            id: randomUUID(),
            ...data,
            updatedAt: new Date(),
          };
          this.stockBalances.push(row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { outletId_ingredientId: { outletId: string; ingredientId: string } };
          data: { currentQty?: Prisma.Decimal; avgCost?: Prisma.Decimal };
        }) => {
          const row = this.stockBalances.find(
            (b) =>
              b.outletId === where.outletId_ingredientId.outletId &&
              b.ingredientId === where.outletId_ingredientId.ingredientId,
          );
          if (!row) throw new Error('StockBalance not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
      },
      supplier: {
        findFirst: async ({
          where,
        }: {
          where: { id?: string; businessId?: string; code?: string; isActive?: boolean };
        }) =>
          this.suppliers.find(
            (s) =>
              (!where.id || s.id === where.id) &&
              (!where.businessId || s.businessId === where.businessId) &&
              (!where.code || s.code === where.code) &&
              (where.isActive === undefined || s.isActive === where.isActive),
          ) ?? null,
        findMany: async ({ where }: { where: { businessId?: string } }) =>
          this.suppliers.filter((s) => !where.businessId || s.businessId === where.businessId),
        count: async ({ where }: { where: { businessId?: string } }) =>
          this.suppliers.filter((s) => !where.businessId || s.businessId === where.businessId)
            .length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            businessId: data.businessId as string,
            name: data.name as string,
            code: data.code as string,
            contactName: (data.contactName as string | null) ?? null,
            email: (data.email as string | null) ?? null,
            phone: (data.phone as string | null) ?? null,
            address: (data.address as string | null) ?? null,
            gstin: (data.gstin as string | null) ?? null,
            paymentTerms: (data.paymentTerms as string | null) ?? null,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          this.suppliers.push(row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = this.suppliers.find((s) => s.id === where.id);
          if (!row) throw new Error('Supplier not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
      },
      purchaseOrder: {
        count: async ({ where }: { where: { outletId: string } }) =>
          this.purchaseOrders.filter((p) => p.outletId === where.outletId).length,
        create: async ({
          data,
        }: {
          data: Record<string, unknown> & { items: { create: Array<Record<string, unknown>> } };
        }) => {
          const now = new Date();
          const poId = randomUUID();
          const po = {
            id: poId,
            outletId: data.outletId as string,
            businessId: data.businessId as string,
            supplierId: data.supplierId as string,
            poNumber: data.poNumber as string,
            status: data.status as PurchaseOrderStatus,
            expectedDate: (data.expectedDate as Date | null) ?? null,
            notes: (data.notes as string | null) ?? null,
            totalAmount: data.totalAmount as Prisma.Decimal,
            createdById: (data.createdById as string | null) ?? null,
            approvedById: null,
            approvedAt: null,
            cancelReason: null,
            createdAt: now,
            updatedAt: now,
          };
          this.purchaseOrders.push(po);
          const createdItems = data.items.create.map((item) => {
            const poItem = {
              id: randomUUID(),
              purchaseOrderId: poId,
              ingredientId: item.ingredientId as string,
              orderedQty: item.orderedQty as Prisma.Decimal,
              unit: item.unit as IngredientUnit,
              unitCost: item.unitCost as Prisma.Decimal,
              totalCost: item.totalCost as Prisma.Decimal,
              receivedQty: new Prisma.Decimal('0'),
              createdAt: now,
              updatedAt: now,
            };
            this.purchaseOrderItems.push(poItem);
            return poItem;
          });
          return {
            ...po,
            supplier: this.suppliers.find((s) => s.id === po.supplierId),
            items: createdItems,
          };
        },
        findFirst: async ({ where }: { where: { id?: string; outletId?: string } }) => {
          const po = this.purchaseOrders.find(
            (p) =>
              (!where.id || p.id === where.id) &&
              (!where.outletId || p.outletId === where.outletId),
          );
          if (!po) return null;
          return {
            ...po,
            supplier: this.suppliers.find((s) => s.id === po.supplierId),
            items: this.purchaseOrderItems.filter((pi) => pi.purchaseOrderId === po.id),
            goodsReceipts: this.goodsReceipts.filter((g) => g.purchaseOrderId === po.id),
          };
        },
        findMany: async ({ where }: { where: { outletId: string } }) =>
          this.purchaseOrders
            .filter((p) => p.outletId === where.outletId)
            .map((po) => ({
              ...po,
              supplier: this.suppliers.find((s) => s.id === po.supplierId),
              items: this.purchaseOrderItems.filter((pi) => pi.purchaseOrderId === po.id),
            })),
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const po = this.purchaseOrders.find((p) => p.id === where.id);
          if (!po) throw new Error('PurchaseOrder not found');
          Object.assign(po, data, { updatedAt: new Date() });
          return {
            ...po,
            items: this.purchaseOrderItems.filter((pi) => pi.purchaseOrderId === po.id),
          };
        },
      },
      purchaseOrderItem: {
        findMany: async ({ where }: { where: { purchaseOrderId: string } }) =>
          this.purchaseOrderItems.filter((pi) => pi.purchaseOrderId === where.purchaseOrderId),
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { receivedQty: { increment: Prisma.Decimal } };
        }) => {
          const pi = this.purchaseOrderItems.find((item) => item.id === where.id);
          if (!pi) throw new Error('PurchaseOrderItem not found');
          pi.receivedQty = pi.receivedQty.add(data.receivedQty.increment);
          pi.updatedAt = new Date();
          return pi;
        },
      },
      goodsReceipt: {
        count: async ({ where }: { where: { outletId: string } }) =>
          this.goodsReceipts.filter((g) => g.outletId === where.outletId).length,
        create: async ({
          data,
        }: {
          data: Record<string, unknown> & { items: { create: Array<Record<string, unknown>> } };
        }) => {
          const now = new Date();
          const grnId = randomUUID();
          const grn = {
            id: grnId,
            outletId: data.outletId as string,
            purchaseOrderId: data.purchaseOrderId as string,
            grnNumber: data.grnNumber as string,
            status: data.status as GrnStatus,
            receivedById: (data.receivedById as string | null) ?? null,
            receivedAt: now,
            notes: (data.notes as string | null) ?? null,
            discrepancyNote: null,
            createdAt: now,
            updatedAt: now,
          };
          this.goodsReceipts.push(grn);
          const createdItems = data.items.create.map((item) => {
            const gi = {
              id: randomUUID(),
              goodsReceiptId: grnId,
              purchaseOrderItemId: item.purchaseOrderItemId as string,
              ingredientId: item.ingredientId as string,
              receivedQty: item.receivedQty as Prisma.Decimal,
              unit: item.unit as IngredientUnit,
              unitCost: item.unitCost as Prisma.Decimal,
              totalCost: item.totalCost as Prisma.Decimal,
              batchNumber: (item.batchNumber as string | null) ?? null,
              expiryDate: (item.expiryDate as Date | null) ?? null,
              qualityStatus: item.qualityStatus as QualityStatus,
              rejectionReason: (item.rejectionReason as string | null) ?? null,
              createdAt: now,
              updatedAt: now,
            };
            this.grnItems.push(gi);
            return gi;
          });
          return { ...grn, items: createdItems };
        },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const grn = this.goodsReceipts.find((g) => g.id === where.id);
          if (!grn) return null;
          return {
            ...grn,
            items: this.grnItems.filter((gi) => gi.goodsReceiptId === grn.id),
          };
        },
        findFirst: async ({ where }: { where: { id?: string; outletId?: string } }) => {
          const grn = this.goodsReceipts.find(
            (g) =>
              (!where.id || g.id === where.id) &&
              (!where.outletId || g.outletId === where.outletId),
          );
          if (!grn) return null;
          return {
            ...grn,
            purchaseOrder: this.purchaseOrders.find((p) => p.id === grn.purchaseOrderId),
            items: this.grnItems.filter((gi) => gi.goodsReceiptId === grn.id),
          };
        },
        findMany: async ({ where }: { where: { outletId: string } }) =>
          this.goodsReceipts
            .filter((g) => g.outletId === where.outletId)
            .map((grn) => ({
              ...grn,
              purchaseOrder: this.purchaseOrders.find((p) => p.id === grn.purchaseOrderId),
              items: this.grnItems.filter((gi) => gi.goodsReceiptId === grn.id),
            })),
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const grn = this.goodsReceipts.find((g) => g.id === where.id);
          if (!grn) throw new Error('GoodsReceipt not found');
          Object.assign(grn, data, { updatedAt: new Date() });
          return {
            ...grn,
            items: this.grnItems.filter((gi) => gi.goodsReceiptId === grn.id),
            purchaseOrder: this.purchaseOrders.find((p) => p.id === grn.purchaseOrderId),
          };
        },
      },
      stockAlert: {
        findFirst: async ({
          where,
        }: {
          where: {
            outletId: string;
            ingredientId: string;
            alertType: StockAlertType;
            isAcknowledged: boolean;
          };
        }) =>
          this.stockAlerts.find(
            (a) =>
              a.outletId === where.outletId &&
              a.ingredientId === where.ingredientId &&
              a.alertType === where.alertType &&
              a.isAcknowledged === where.isAcknowledged,
          ) ?? null,
        findUnique: async ({ where }: { where: { id: string } }) =>
          this.stockAlerts.find((a) => a.id === where.id) ?? null,
        findMany: async ({ where }: { where: { outletId: string; isAcknowledged: boolean } }) =>
          this.stockAlerts
            .filter(
              (a) => a.outletId === where.outletId && a.isAcknowledged === where.isAcknowledged,
            )
            .map((a) => ({
              ...a,
              ingredient: this.ingredients.find((i) => i.id === a.ingredientId),
            })),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row = {
            id: randomUUID(),
            outletId: data.outletId as string,
            ingredientId: data.ingredientId as string,
            alertType: data.alertType as StockAlertType,
            currentQty: data.currentQty as Prisma.Decimal,
            thresholdQty: data.thresholdQty as Prisma.Decimal,
            isAcknowledged: false,
            acknowledgedById: null,
            acknowledgedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.stockAlerts.push(row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = this.stockAlerts.find((a) => a.id === where.id);
          if (!row) throw new Error('StockAlert not found');
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
      },
    };

    return prismaObj as unknown as PrismaService;
  }

  private hydrateUser(user: (typeof this.users)[number]) {
    const roles = this.userRoles
      .filter((ur) => ur.userId === user.id)
      .map((ur) => {
        const role = this.roles.find((r) => r.id === ur.roleId)!;
        const perms = this.rolePermissions
          .filter((rp) => rp.roleId === role.id)
          .map((rp) => ({ permission: this.permissions.find((p) => p.id === rp.permissionId)! }));
        return {
          role: {
            ...role,
            rolePermissions: perms,
          },
          businessId: ur.businessId,
          outletId: ur.outletId,
        };
      });

    return {
      ...user,
      userRoles: roles,
      businessUsers: this.businessUsers
        .filter((bu) => bu.userId === user.id)
        .map((bu) => ({
          ...bu,
          business: this.businesses.find((b) => b.id === bu.businessId)!,
        })),
      outletAccesses: this.userOutletAccess
        .filter((oa) => oa.userId === user.id)
        .map((oa) => ({
          ...oa,
          outlet: this.outlets.find((o) => o.id === oa.outletId)!,
        })),
    };
  }
}

describe('Inventory, Recipes & Procurement (e2e)', () => {
  let app: INestApplication;
  let store: InMemoryInventoryPrisma;
  let stockDeductionService: StockDeductionService;
  let token: string;

  const businessId = randomUUID();
  const outlet1Id = randomUUID();
  const outlet2Id = randomUUID();
  const userId = randomUUID();
  const menuItemId = randomUUID();
  const orderId = randomUUID();

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'Password123!' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryInventoryPrisma();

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
      name: 'Inventory Test Biz',
      code: 'INV-BIZ',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({ businessId, defaultCurrency: 'INR', timezone: 'Asia/Kolkata' });

    store.outlets.push(
      {
        id: outlet1Id,
        businessId,
        name: 'Outlet One',
        code: 'OUT-1',
        timezone: 'Asia/Kolkata',
        status: OutletStatus.ACTIVE,
        isActive: true,
      },
      {
        id: outlet2Id,
        businessId,
        name: 'Outlet Two',
        code: 'OUT-2',
        timezone: 'Asia/Kolkata',
        status: OutletStatus.ACTIVE,
        isActive: true,
      },
    );
    store.outletSettings.push(
      {
        outletId: outlet1Id,
        timezone: 'Asia/Kolkata',
        operationalStatus: OutletOperationalStatus.OPEN,
        preferences: null,
      },
      {
        outletId: outlet2Id,
        timezone: 'Asia/Kolkata',
        operationalStatus: OutletOperationalStatus.OPEN,
        preferences: null,
      },
    );

    const pwdHash = await hashPassword('Password123!');
    store.users.push({
      id: userId,
      name: 'Manager Inv',
      email: 'mgrinv@test.com',
      username: 'mgrinv',
      phone: null,
      passwordHash: pwdHash,
      status: UserStatus.ACTIVE,
      lastLoginAt: null,
      passwordChangedAt: null,
    });
    store.businessUsers.push({ userId, businessId, isOwner: true, isActive: true });
    store.userOutletAccess.push(
      { userId, outletId: outlet1Id, isActive: true },
      { userId, outletId: outlet2Id, isActive: true },
    );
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
      itemType: MenuItemType.VEG,
      basePrice: new Prisma.Decimal('250.00'),
      status: MenuRecordStatus.ACTIVE,
    });

    store.orders.push({
      id: orderId,
      outletId: outlet1Id,
      businessId,
      orderNumber: 'ORD-0001',
      orderType: OrderType.DINE_IN,
      status: OrderStatus.COMPLETED,
      taxMode: TaxMode.EXCLUSIVE,
      totalAmount: new Prisma.Decimal('500.00'),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    store.orderItems.push({
      id: randomUUID(),
      orderId,
      menuItemId,
      quantity: 2,
      status: OrderItemStatus.SERVED,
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
    stockDeductionService = moduleFixture.get(StockDeductionService);
    token = await loginAs('mgrinv', '10.90.0.1');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('executes ingredient -> recipe -> PO -> GRN -> stock deduction -> alert -> inter-outlet transfer', async () => {
    // 1. Create ingredient
    const ingRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/ingredients`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Paneer',
        code: 'ING-PANEER',
        unit: IngredientUnit.KG,
        reorderLevel: 8,
        reorderQty: 15,
        standardCost: 300,
      })
      .expect(201);
    const ingredientId = (ingRes.body as { data: { id: string } }).data.id;

    // 2. Define recipe for Paneer Tikka (0.5 kg per portion)
    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/ingredients/${menuItemId}/recipe`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        ingredients: [
          {
            ingredientId,
            quantity: 0.5,
            unit: IngredientUnit.KG,
            yieldPercent: 100,
            wastagePercent: 0,
          },
        ],
      })
      .expect(201);

    // 3. Create supplier -> PO -> submit -> approve -> GRN -> confirm (10 KG received)
    const supRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${businessId}/suppliers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Fresh Dairy', code: 'SUP-DAIRY' })
      .expect(201);
    const supplierId = (supRes.body as { data: { id: string } }).data.id;

    const poRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outlet1Id}/purchase-orders`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        supplierId,
        items: [{ ingredientId, orderedQty: 10, unit: IngredientUnit.KG, unitCost: 300 }],
      })
      .expect(201);
    const poId = (poRes.body as { data: { id: string; items: Array<{ id: string }> } }).data.id;
    const poItemId = (poRes.body as { data: { items: Array<{ id: string }> } }).data.items[0].id;

    await request(app.getHttpServer() as App)
      .patch(`/api/v1/purchase-orders/${poId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer() as App)
      .patch(`/api/v1/purchase-orders/${poId}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const grnRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outlet1Id}/grn`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        purchaseOrderId: poId,
        items: [
          {
            purchaseOrderItemId: poItemId,
            ingredientId,
            receivedQty: 10,
            unit: IngredientUnit.KG,
            unitCost: 300,
            batchNumber: 'BATCH-001',
            qualityStatus: QualityStatus.ACCEPTED,
          },
        ],
      })
      .expect(201);
    const grnId = (grnRes.body as { data: { id: string } }).data.id;

    const confirmRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/grn/${grnId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(
      (confirmRes.body as { data: { purchaseOrder: { status: string } } }).data.purchaseOrder
        .status,
    ).toBe(PurchaseOrderStatus.RECEIVED);

    // 4. Deduct stock for completed order (2 * 0.5 = 1 KG -> balance becomes 9 KG)
    await stockDeductionService.deductForOrder(orderId);

    // 5. Transfer 2 KG from Outlet 1 to Outlet 2 -> Outlet 1 balance = 7 KG (below reorderLevel 8)
    await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outlet1Id}/stock/transfer`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        ingredientId,
        destinationOutletId: outlet2Id,
        qty: 2,
      })
      .expect(201);

    const ledgerRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outlet1Id}/stock/ledger`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const ledgerItems = (ledgerRes.body as { data: { items: Array<{ movementType: string }> } })
      .data.items;
    expect(ledgerItems.some((l) => l.movementType === StockMovementType.PURCHASE)).toBe(true);
    expect(ledgerItems.some((l) => l.movementType === StockMovementType.SALE_DEDUCTION)).toBe(true);
    expect(ledgerItems.some((l) => l.movementType === StockMovementType.TRANSFER_OUT)).toBe(true);

    const destLedgerRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outlet2Id}/stock/ledger`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const destItems = (destLedgerRes.body as { data: { items: Array<{ movementType: string }> } })
      .data.items;
    expect(destItems.some((l) => l.movementType === StockMovementType.TRANSFER_IN)).toBe(true);

    // 6. Verify low stock alert if triggered (or trigger another deduction to cross <= 8)
    await stockDeductionService.deductForOrder(orderId);
    const alertsRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outlet1Id}/stock/alerts`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const alerts = (alertsRes.body as { data: Array<{ id: string; alertType: string }> }).data;
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0].alertType).toBe(StockAlertType.LOW_STOCK);

    await request(app.getHttpServer() as App)
      .patch(`/api/v1/stock/alerts/${alerts[0].id}/acknowledge`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
