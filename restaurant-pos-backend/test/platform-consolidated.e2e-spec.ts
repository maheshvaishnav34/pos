import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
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
import { PrismaService } from '../src/database/prisma.service.js';
import {
  AttendanceStatus,
  BusinessStatus,
  NotificationChannel,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  OutletStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  RoleScope,
  SubscriptionStatus,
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

interface MemNotification {
  id: string;
  userId: string;
  businessId: string | null;
  outletId: string | null;
  type: string;
  title: string;
  body: string;
  metadata: Prisma.JsonValue | null;
  isRead: boolean;
  readAt: Date | null;
  deliveredAt: Date | null;
  channel: NotificationChannel;
  createdAt: Date;
  updatedAt: Date;
}

interface MemSubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  maxOutlets: number;
  maxUsers: number;
  features: Prisma.JsonValue;
  monthlyPrice: Prisma.Decimal;
  annualPrice: Prisma.Decimal;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemBusinessSubscription {
  id: string;
  businessId: string;
  planId: string;
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelledAt: Date | null;
  cancelReason: string | null;
  createdAt: Date;
  updatedAt: Date;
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

class InMemoryStep15Prisma {
  businesses: Array<{
    id: string;
    name: string;
    legalName: string | null;
    code: string;
    businessType: string | null;
    email: string | null;
    phone: string | null;
    status: BusinessStatus;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  businessSettings: Array<{ businessId: string; defaultCurrency: string; timezone: string }> = [];
  outlets: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    timezone: string;
    status: OutletStatus;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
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
    createdAt: Date;
    updatedAt: Date;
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
    id: string;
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
  auditLogs: Array<{
    id: string;
    actorUserId: string | null;
    businessId: string | null;
    outletId: string | null;
    action: string;
    targetType: string | null;
    targetId: string | null;
    status: string;
    createdAt: Date;
  }> = [];

  orders: Array<{
    id: string;
    outletId: string;
    orderType: OrderType;
    status: OrderStatus;
    subtotal: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    serviceCharge: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    createdAt: Date;
  }> = [];
  payments: Array<{
    id: string;
    outletId: string;
    paymentMethod: PaymentMethod;
    status: PaymentStatus;
    amount: Prisma.Decimal;
    processedAt: Date;
  }> = [];
  refunds: Array<{
    id: string;
    outletId: string;
    status: RefundStatus;
    amount: Prisma.Decimal;
    completedAt: Date | null;
  }> = [];
  stockBalances: Array<{
    outletId: string;
    ingredientId: string;
    currentQty: Prisma.Decimal;
  }> = [];
  stockAlerts: Array<{
    id: string;
    outletId: string;
    alertType: string;
    isAcknowledged: boolean;
  }> = [];
  staffProfiles: Array<{ id: string; outletId: string; isActive: boolean }> = [];
  staffAttendances: Array<{
    id: string;
    outletId: string;
    attendanceDate: Date;
    status: AttendanceStatus;
    workMinutes: number;
    overtimeMinutes: number;
  }> = [];
  cashierShifts: Array<{ id: string; outletId: string; openedAt: Date }> = [];

  notifications: MemNotification[] = [];
  subscriptionPlans: MemSubscriptionPlan[] = [];
  businessSubscriptions: MemBusinessSubscription[] = [];

  private hydrateUser(u: InMemoryStep15Prisma['users'][number]) {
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

  asPrismaService(): PrismaService {
    const prismaObj = {
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(prismaObj),
      checkHealth: () => Promise.resolve({ status: 'up', latencyMs: 1 }),
      auditLog: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const entry = {
            id: randomUUID(),
            actorUserId: (data.actorUserId as string | null) ?? null,
            businessId: (data.businessId as string | null) ?? null,
            outletId: (data.outletId as string | null) ?? null,
            action: (data.action as string | undefined) ?? '',
            targetType: (data.targetType as string | null) ?? null,
            targetId: (data.targetId as string | null) ?? null,
            status: (data.status as string | undefined) ?? 'SUCCESS',
            createdAt: new Date(),
          };
          this.auditLogs.push(entry);
          return Promise.resolve(entry);
        },
        findMany: ({ where }: { where?: { businessId?: string; action?: string } } = {}) =>
          Promise.resolve(
            this.auditLogs.filter(
              (a) =>
                (!where?.businessId || a.businessId === where.businessId) &&
                (!where?.action || a.action === where.action),
            ),
          ),
        count: ({ where }: { where?: { businessId?: string; action?: string } } = {}) =>
          Promise.resolve(
            this.auditLogs.filter(
              (a) =>
                (!where?.businessId || a.businessId === where.businessId) &&
                (!where?.action || a.action === where.action),
            ).length,
          ),
      },
      business: {
        findUnique: ({ where }: { where: { id?: string; code?: string } }) => {
          const b = this.businesses.find((x) =>
            where.id ? x.id === where.id : where.code ? x.code === where.code : false,
          );
          if (!b) return Promise.resolve(null);
          return Promise.resolve({
            ...b,
            settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
          });
        },
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) =>
          Promise.resolve(
            this.businesses
              .filter((b) => !where?.id?.in || where.id.in.includes(b.id))
              .map((b) => ({
                ...b,
                _count: {
                  outlets: this.outlets.filter((o) => o.businessId === b.id).length,
                  businessUsers: this.businessUsers.filter((bu) => bu.businessId === b.id).length,
                },
              })),
          ),
        count: () => Promise.resolve(this.businesses.length),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const b = {
            id: randomUUID(),
            name: String(data.name),
            legalName: (data.legalName as string | null) ?? null,
            code: String(data.code),
            businessType: (data.businessType as string | null) ?? null,
            email: (data.email as string | null) ?? null,
            phone: (data.phone as string | null) ?? null,
            status: (data.status as BusinessStatus) ?? BusinessStatus.ACTIVE,
            isActive: Boolean(data.isActive ?? true),
            createdAt: now,
            updatedAt: now,
          };
          this.businesses.push(b);
          return Promise.resolve(b);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const b = this.businesses.find((x) => x.id === where.id)!;
          Object.assign(b, data, { updatedAt: new Date() });
          return Promise.resolve(b);
        },
      },
      businessSettings: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            businessId: String(data.businessId),
            defaultCurrency: (data.defaultCurrency as string | undefined) ?? 'INR',
            timezone: (data.timezone as string | undefined) ?? 'Asia/Kolkata',
          };
          this.businessSettings.push(row);
          return Promise.resolve(row);
        },
      },
      businessUser: {
        count: ({ where }: { where: { businessId: string; isActive?: boolean } }) =>
          Promise.resolve(
            this.businessUsers.filter(
              (bu) =>
                bu.businessId === where.businessId &&
                (where.isActive === undefined || bu.isActive === where.isActive),
            ).length,
          ),
        findMany: ({
          where,
        }: {
          where: { businessId: string; isOwner?: boolean; isActive?: boolean };
        }) =>
          Promise.resolve(
            this.businessUsers.filter(
              (bu) =>
                bu.businessId === where.businessId &&
                (where.isOwner === undefined || bu.isOwner === where.isOwner) &&
                (where.isActive === undefined || bu.isActive === where.isActive),
            ),
          ),
        createMany: ({
          data,
        }: {
          data: Array<{ userId: string; businessId: string; isOwner: boolean; isActive: boolean }>;
        }) => {
          for (const d of data) {
            this.businessUsers.push(d);
          }
          return Promise.resolve({ count: data.length });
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
            business: { id: biz.id, name: biz.name, code: biz.code, status: biz.status },
            settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
          });
        },
        findMany: ({ where }: { where?: { businessId?: string; id?: { in?: string[] } } } = {}) =>
          Promise.resolve(
            this.outlets
              .filter(
                (o) =>
                  (!where?.businessId || o.businessId === where.businessId) &&
                  (!where?.id?.in || where.id.in.includes(o.id)),
              )
              .map((o) => ({
                ...o,
                settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
              })),
          ),
        count: ({ where }: { where: { businessId: string; isActive?: boolean } }) =>
          Promise.resolve(
            this.outlets.filter(
              (o) =>
                o.businessId === where.businessId &&
                (where.isActive === undefined || o.isActive === where.isActive),
            ).length,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const outlet = {
            id: randomUUID(),
            businessId: String(data.businessId),
            name: String(data.name),
            code: String(data.code),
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
            outletId: String(data.outletId),
            timezone: (data.timezone as string | undefined) ?? 'UTC',
            operationalStatus: OutletOperationalStatus.OPEN,
            preferences: null,
          };
          this.outletSettings.push(s);
          return Promise.resolve(s);
        },
      },
      userOutletAccess: {
        findMany: ({ where }: { where: { outletId: string; isActive?: boolean } }) =>
          Promise.resolve(
            this.userOutletAccess.filter(
              (oa) =>
                oa.outletId === where.outletId &&
                (where.isActive === undefined || oa.isActive === where.isActive),
            ),
          ),
        createMany: ({
          data,
        }: {
          data: Array<{ userId: string; outletId: string; isActive: boolean }>;
        }) => {
          for (const d of data) {
            this.userOutletAccess.push({ id: randomUUID(), ...d });
          }
          return Promise.resolve({ count: data.length });
        },
      },
      userRole: {
        createMany: ({
          data,
        }: {
          data: Array<{
            userId: string;
            roleId: string;
            businessId?: string | null;
            outletId?: string | null;
          }>;
        }) => {
          for (const d of data) {
            this.userRoles.push({
              id: randomUUID(),
              userId: d.userId,
              roleId: d.roleId,
              businessId: d.businessId ?? null,
              outletId: d.outletId ?? null,
            });
          }
          return Promise.resolve({ count: data.length });
        },
      },
      role: {
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) =>
          Promise.resolve(
            this.roles
              .filter((r) => !where?.id?.in || where.id.in.includes(r.id))
              .map((r) => ({
                ...r,
                rolePermissions: this.rolePermissions
                  .filter((rp) => rp.roleId === r.id)
                  .map((rp) => ({
                    ...rp,
                    permission: this.permissions.find((p) => p.id === rp.permissionId)!,
                  })),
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
        findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
          const u = this.users.find((x) => x.id === where.id)!;
          return Promise.resolve(this.hydrateUser(u));
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const u = {
            id: randomUUID(),
            name: String(data.name),
            email: String(data.email),
            username: String(data.username),
            phone: (data.phone as string | null) ?? null,
            passwordHash: String(data.passwordHash),
            status: (data.status as UserStatus) ?? UserStatus.ACTIVE,
            lastLoginAt: null,
            passwordChangedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          this.users.push(u);
          return Promise.resolve(u);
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
      order: {
        findMany: ({
          where,
        }: {
          where: {
            outletId?: { in?: string[] };
            status?: OrderStatus;
            createdAt?: { gte?: Date; lte?: Date };
          };
        }) =>
          Promise.resolve(
            this.orders.filter(
              (o) =>
                (!where.outletId?.in || where.outletId.in.includes(o.outletId)) &&
                (!where.status || o.status === where.status) &&
                (!where.createdAt?.gte || o.createdAt >= where.createdAt.gte) &&
                (!where.createdAt?.lte || o.createdAt <= where.createdAt.lte),
            ),
          ),
      },
      payment: {
        findMany: ({
          where,
        }: {
          where: { outletId?: { in?: string[] }; status?: { notIn?: PaymentStatus[] } };
        }) =>
          Promise.resolve(
            this.payments.filter(
              (p) =>
                (!where.outletId?.in || where.outletId.in.includes(p.outletId)) &&
                (!where.status?.notIn || !where.status.notIn.includes(p.status)),
            ),
          ),
      },
      refund: {
        findMany: ({ where }: { where: { outletId?: { in?: string[] }; status?: RefundStatus } }) =>
          Promise.resolve(
            this.refunds.filter(
              (r) =>
                (!where.outletId?.in || where.outletId.in.includes(r.outletId)) &&
                (!where.status || r.status === where.status),
            ),
          ),
      },
      stockBalance: {
        findMany: ({ where }: { where: { outletId?: { in?: string[] } } }) =>
          Promise.resolve(
            this.stockBalances.filter(
              (b) => !where.outletId?.in || where.outletId.in.includes(b.outletId),
            ),
          ),
      },
      stockAlert: {
        findMany: ({
          where,
        }: {
          where: { outletId?: { in?: string[] }; isAcknowledged?: boolean };
        }) =>
          Promise.resolve(
            this.stockAlerts.filter(
              (a) =>
                (!where.outletId?.in || where.outletId.in.includes(a.outletId)) &&
                (where.isAcknowledged === undefined || a.isAcknowledged === where.isAcknowledged),
            ),
          ),
      },
      staffProfile: {
        findMany: ({ where }: { where: { outletId?: { in?: string[] } } }) =>
          Promise.resolve(
            this.staffProfiles.filter(
              (sp) => !where.outletId?.in || where.outletId.in.includes(sp.outletId),
            ),
          ),
      },
      staffAttendance: {
        findMany: ({ where }: { where: { outletId?: { in?: string[] } } }) =>
          Promise.resolve(
            this.staffAttendances.filter(
              (a) => !where.outletId?.in || where.outletId.in.includes(a.outletId),
            ),
          ),
      },
      cashierShift: {
        findMany: ({ where }: { where: { outletId?: { in?: string[] } } }) =>
          Promise.resolve(
            this.cashierShifts.filter(
              (cs) => !where.outletId?.in || where.outletId.in.includes(cs.outletId),
            ),
          ),
      },
      notification: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const n: MemNotification = {
            id: randomUUID(),
            userId: String(data.userId),
            businessId: (data.businessId as string | null) ?? null,
            outletId: (data.outletId as string | null) ?? null,
            type: String(data.type),
            title: String(data.title),
            body: String(data.body),
            metadata: (data.metadata as Prisma.JsonValue | null) ?? null,
            isRead: false,
            readAt: null,
            deliveredAt: (data.deliveredAt as Date | null) ?? now,
            channel: (data.channel as NotificationChannel) ?? NotificationChannel.IN_APP,
            createdAt: now,
            updatedAt: now,
          };
          this.notifications.push(n);
          return Promise.resolve(n);
        },
        findMany: ({ where }: { where: { userId?: string; isRead?: boolean; type?: string } }) =>
          Promise.resolve(
            this.notifications.filter(
              (n) =>
                (!where.userId || n.userId === where.userId) &&
                (where.isRead === undefined || n.isRead === where.isRead) &&
                (!where.type || n.type === where.type),
            ),
          ),
        count: ({ where }: { where: { userId?: string; isRead?: boolean } }) =>
          Promise.resolve(
            this.notifications.filter(
              (n) =>
                (!where.userId || n.userId === where.userId) &&
                (where.isRead === undefined || n.isRead === where.isRead),
            ).length,
          ),
        findFirst: ({ where }: { where: { id?: string; userId?: string } }) =>
          Promise.resolve(
            this.notifications.find(
              (n) =>
                (!where.id || n.id === where.id) && (!where.userId || n.userId === where.userId),
            ) ?? null,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const n = this.notifications.find((x) => x.id === where.id)!;
          Object.assign(n, data, { updatedAt: new Date() });
          return Promise.resolve(n);
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { userId: string; isRead?: boolean };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const n of this.notifications) {
            if (
              n.userId === where.userId &&
              (where.isRead === undefined || n.isRead === where.isRead)
            ) {
              Object.assign(n, data);
              count += 1;
            }
          }
          return Promise.resolve({ count });
        },
        delete: ({ where }: { where: { id: string } }) => {
          this.notifications = this.notifications.filter((n) => n.id !== where.id);
          return Promise.resolve({ id: where.id });
        },
      },
      subscriptionPlan: {
        findMany: () => Promise.resolve([...this.subscriptionPlans]),
        findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
          Promise.resolve(
            this.subscriptionPlans.find((p) =>
              where.id ? p.id === where.id : where.code ? p.code === where.code : false,
            ) ?? null,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemSubscriptionPlan = {
            id: randomUUID(),
            name: String(data.name),
            code: String(data.code),
            description: (data.description as string | null) ?? null,
            maxOutlets: Number(data.maxOutlets),
            maxUsers: Number(data.maxUsers),
            features: (data.features as Prisma.JsonValue) ?? {},
            monthlyPrice: new Prisma.Decimal(data.monthlyPrice as string | Prisma.Decimal),
            annualPrice: new Prisma.Decimal(data.annualPrice as string | Prisma.Decimal),
            isActive: Boolean(data.isActive ?? true),
            createdAt: now,
            updatedAt: now,
          };
          this.subscriptionPlans.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.subscriptionPlans.find((p) => p.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
      businessSubscription: {
        findUnique: ({ where }: { where: { id?: string; businessId?: string } }) => {
          const sub = this.businessSubscriptions.find((s) =>
            where.id
              ? s.id === where.id
              : where.businessId
                ? s.businessId === where.businessId
                : false,
          );
          if (!sub) return Promise.resolve(null);
          return Promise.resolve({
            ...sub,
            plan: this.subscriptionPlans.find((p) => p.id === sub.planId)!,
            business: this.businesses.find((b) => b.id === sub.businessId)!,
          });
        },
        findMany: () =>
          Promise.resolve(
            this.businessSubscriptions.map((sub) => ({
              ...sub,
              plan: this.subscriptionPlans.find((p) => p.id === sub.planId)!,
              business: this.businesses.find((b) => b.id === sub.businessId)!,
            })),
          ),
        count: () => Promise.resolve(this.businessSubscriptions.length),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const sub: MemBusinessSubscription = {
            id: randomUUID(),
            businessId: String(data.businessId),
            planId: String(data.planId),
            status: (data.status as SubscriptionStatus) ?? SubscriptionStatus.ACTIVE,
            trialEndsAt: (data.trialEndsAt as Date | null) ?? null,
            currentPeriodStart: (data.currentPeriodStart as Date) ?? now,
            currentPeriodEnd: (data.currentPeriodEnd as Date) ?? now,
            cancelledAt: null,
            cancelReason: null,
            createdAt: now,
            updatedAt: now,
          };
          this.businessSubscriptions.push(sub);
          return Promise.resolve({
            ...sub,
            plan: this.subscriptionPlans.find((p) => p.id === sub.planId)!,
            business: this.businesses.find((b) => b.id === sub.businessId)!,
          });
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const sub = this.businessSubscriptions.find((s) => s.id === where.id)!;
          Object.assign(sub, data, { updatedAt: new Date() });
          return Promise.resolve({
            ...sub,
            plan: this.subscriptionPlans.find((p) => p.id === sub.planId)!,
            business: this.businesses.find((b) => b.id === sub.businessId)!,
          });
        },
      },
    };

    return prismaObj as unknown as PrismaService;
  }
}

describe('Multi-Outlet Consolidated, Notifications & Platform Admin (Step 15 E2E)', () => {
  let app: INestApplication;
  let wsBaseUrl: string;
  let store: InMemoryStep15Prisma;
  let superAdminToken: string;
  let ownerAToken: string;
  let managerAToken: string;
  const openSockets: ClientSocket[] = [];

  const bizAId = randomUUID();
  const bizBId = randomUUID();
  const outletA1Id = randomUUID();
  const outletB1Id = randomUUID();
  const superAdminId = randomUUID();
  const ownerAId = randomUUID();
  const managerAId = randomUUID();
  let starterPlanId = '';
  let proPlanId = '';
  let bizASubId = '';
  let outletA2Id = '';
  let managerRoleId = '';

  async function loginAs(username: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier: username, password: 'Password123!' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryStep15Prisma();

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
    managerRoleId = roleIdByCode.get('MANAGER')!;

    const now = new Date();
    store.businesses.push(
      {
        id: bizAId,
        name: 'Alpha Dining Group',
        legalName: null,
        code: 'ALPHA',
        businessType: 'FINE_DINE',
        email: null,
        phone: null,
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: bizBId,
        name: 'Beta Foods',
        legalName: null,
        code: 'BETA',
        businessType: 'QSR',
        email: null,
        phone: null,
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    );
    store.businessSettings.push(
      { businessId: bizAId, defaultCurrency: 'INR', timezone: 'UTC' },
      { businessId: bizBId, defaultCurrency: 'INR', timezone: 'UTC' },
    );

    store.outlets.push(
      {
        id: outletA1Id,
        businessId: bizAId,
        name: 'Alpha Downtown',
        code: 'ALPHA-1',
        timezone: 'UTC',
        status: OutletStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: outletB1Id,
        businessId: bizBId,
        name: 'Beta Uptown',
        code: 'BETA-1',
        timezone: 'UTC',
        status: OutletStatus.ACTIVE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    );

    const pwdHash = await hashPassword('Password123!');
    store.users.push(
      {
        id: superAdminId,
        name: 'Platform Super Admin',
        email: 'sa@platform.com',
        username: 'platformsa',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ownerAId,
        name: 'Alpha Owner',
        email: 'owner@alpha.com',
        username: 'alphaowner',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: managerAId,
        name: 'Alpha Manager',
        email: 'mgr@alpha.com',
        username: 'alphamgr',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    );
    store.businessUsers.push(
      { userId: ownerAId, businessId: bizAId, isOwner: true, isActive: true },
      { userId: managerAId, businessId: bizAId, isOwner: false, isActive: true },
    );
    store.userOutletAccess.push(
      { id: randomUUID(), userId: ownerAId, outletId: outletA1Id, isActive: true },
      { id: randomUUID(), userId: managerAId, outletId: outletA1Id, isActive: true },
    );
    store.userRoles.push(
      {
        id: randomUUID(),
        userId: superAdminId,
        roleId: roleIdByCode.get('SUPER_ADMIN')!,
        businessId: null,
        outletId: null,
      },
      {
        id: randomUUID(),
        userId: ownerAId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: bizAId,
        outletId: null,
      },
      {
        id: randomUUID(),
        userId: managerAId,
        roleId: roleIdByCode.get('MANAGER')!,
        businessId: bizAId,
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
    await expressApp.listen(0);

    app = expressApp;
    const addr = expressApp.getHttpServer().address() as AddressInfo;
    wsBaseUrl = `http://127.0.0.1:${addr.port}`;

    superAdminToken = await loginAs('platformsa', '10.95.0.1');
    ownerAToken = await loginAs('alphaowner', '10.95.0.2');
    managerAToken = await loginAs('alphamgr', '10.95.0.3');
  });

  afterAll(async () => {
    for (const sock of openSockets) {
      sock.disconnect();
    }
    if (app) {
      await app.close();
    }
  });

  it('enforces SUPER_ADMIN platform RBAC, 402 subscription limits, multi-outlet consolidated caching/isolation, and real-time notification delivery', async () => {
    // 1. BUSINESS_OWNER cannot access platform admin endpoints
    await request(app.getHttpServer() as App)
      .get('/api/v1/platform/businesses')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // 2. SUPER_ADMIN creates Starter (1 outlet, 2 users) and Pro plans, assigns Starter to Alpha Biz
    const starterRes = await request(app.getHttpServer() as App)
      .post('/api/v1/platform/subscription-plans')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Starter Plan',
        code: 'STARTER_1',
        maxOutlets: 1,
        maxUsers: 2,
        features: { kds: false },
        monthlyPrice: '999.00',
        annualPrice: '9990.00',
      })
      .expect(201);
    starterPlanId = (starterRes.body as { data: { id: string } }).data.id;

    const proRes = await request(app.getHttpServer() as App)
      .post('/api/v1/platform/subscription-plans')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Pro Multi-Outlet',
        code: 'PRO_5',
        maxOutlets: 5,
        maxUsers: 10,
        features: { kds: true, consolidated: true },
        monthlyPrice: '2999.00',
        annualPrice: '29990.00',
      })
      .expect(201);
    proPlanId = (proRes.body as { data: { id: string } }).data.id;

    const subRes = await request(app.getHttpServer() as App)
      .post('/api/v1/platform/subscriptions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        businessId: bizAId,
        planId: starterPlanId,
        status: SubscriptionStatus.ACTIVE,
      })
      .expect(201);
    bizASubId = (subRes.body as { data: { id: string } }).data.id;

    // 3. Exceeding maxOutlets (1) or maxUsers (2) returns 402 Payment Required
    await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${bizAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Blocked Second Outlet', outletCode: 'ALPHA-2' })
      .expect(402);

    await request(app.getHttpServer() as App)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'Extra Staff Blocked',
        email: 'extra@alpha.com',
        username: 'extrastaff',
        password: 'Password123!',
        businessIds: [bizAId],
        outletIds: [outletA1Id],
        roleAssignments: [{ roleId: managerRoleId, businessId: bizAId, outletId: outletA1Id }],
      })
      .expect(402);

    // Upgrade subscription to Pro Plan -> Outlet 2 succeeds
    await request(app.getHttpServer() as App)
      .patch(`/api/v1/platform/subscriptions/${bizASubId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ planId: proPlanId })
      .expect(200);

    const outlet2Res = await request(app.getHttpServer() as App)
      .post(`/api/v1/businesses/${bizAId}/outlets`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ outletName: 'Alpha Airport', outletCode: 'ALPHA-2' })
      .expect(201);
    outletA2Id = (outlet2Res.body as { data: { id: string } }).data.id;

    // 4. Consolidated reports across Alpha's two outlets (with 5m cache + strict tenant isolation)
    const txDate = new Date('2026-11-15T12:00:00.000Z');
    store.orders.push(
      {
        id: randomUUID(),
        outletId: outletA1Id,
        orderType: OrderType.DINE_IN,
        status: OrderStatus.COMPLETED,
        subtotal: new Prisma.Decimal('200.00'),
        discountAmount: new Prisma.Decimal('0.00'),
        taxAmount: new Prisma.Decimal('10.00'),
        serviceCharge: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('210.00'),
        createdAt: txDate,
      },
      {
        id: randomUUID(),
        outletId: outletA2Id,
        orderType: OrderType.TAKEAWAY,
        status: OrderStatus.COMPLETED,
        subtotal: new Prisma.Decimal('300.00'),
        discountAmount: new Prisma.Decimal('0.00'),
        taxAmount: new Prisma.Decimal('15.00'),
        serviceCharge: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('315.00'),
        createdAt: txDate,
      },
      {
        id: randomUUID(),
        outletId: outletB1Id,
        orderType: OrderType.DINE_IN,
        status: OrderStatus.COMPLETED,
        subtotal: new Prisma.Decimal('999.00'),
        discountAmount: new Prisma.Decimal('0.00'),
        taxAmount: new Prisma.Decimal('50.00'),
        serviceCharge: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('1049.00'),
        createdAt: txDate,
      },
    );
    store.payments.push(
      {
        id: randomUUID(),
        outletId: outletA1Id,
        paymentMethod: PaymentMethod.CASH,
        status: PaymentStatus.COMPLETED,
        amount: new Prisma.Decimal('210.00'),
        processedAt: txDate,
      },
      {
        id: randomUUID(),
        outletId: outletA2Id,
        paymentMethod: PaymentMethod.UPI,
        status: PaymentStatus.COMPLETED,
        amount: new Prisma.Decimal('315.00'),
        processedAt: txDate,
      },
    );
    store.staffAttendances.push({
      id: randomUUID(),
      outletId: outletA1Id,
      attendanceDate: txDate,
      status: AttendanceStatus.PRESENT,
      workMinutes: 480,
      overtimeMinutes: 0,
    });

    const sales1Res = await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${bizAId}/consolidated/sales`)
      .query({ from: '2026-11-01', to: '2026-11-30' })
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    const sales1 = (
      sales1Res.body as {
        data: { totalOrders: number; netSales: string; cached: boolean; byOutlet: unknown[] };
      }
    ).data;
    expect(sales1.totalOrders).toBe(2);
    expect(sales1.netSales).toBe('525.00');
    expect(sales1.cached).toBe(false);
    expect(sales1.byOutlet).toHaveLength(2);

    const sales2Res = await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${bizAId}/consolidated/sales`)
      .query({ from: '2026-11-01', to: '2026-11-30' })
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect((sales2Res.body as { data: { cached: boolean } }).data.cached).toBe(true);

    // Cross-tenant isolation on consolidated endpoints
    await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${bizBId}/consolidated/sales`)
      .query({ from: '2026-11-01', to: '2026-11-30' })
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${bizAId}/consolidated/sales`)
      .query({ from: '2026-11-01', to: '2026-11-30', outletIds: outletB1Id })
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    const cmpRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/businesses/${bizAId}/consolidated/outlet-comparison`)
      .query({ from: '2026-11-01', to: '2026-11-30' })
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    const cmpOutlets = (
      cmpRes.body as {
        data: { outlets: Array<{ outletId: string; netSales: string }> };
      }
    ).data.outlets;
    expect(cmpOutlets[0]?.outletId).toBe(outletA2Id);
    expect(cmpOutlets[0]?.netSales).toBe('315.00');

    // 5. Real-time WebSocket notification delivery & DB inbox lifecycle
    const mgrSocket = createSocketClient(wsBaseUrl, {
      transports: ['websocket'],
      extraHeaders: { Authorization: `Bearer ${managerAToken}` },
    });
    openSockets.push(mgrSocket);
    await waitForEvent<void>(mgrSocket, 'connect');

    const notifPromise = waitForEvent<{ id: string; userId: string; title: string }>(
      mgrSocket,
      'notification:new',
    );

    await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletA1Id}/notifications/broadcast`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        type: 'SHIFT_REMINDER',
        title: 'Dinner Briefing',
        body: 'Menu update before dinner service',
      })
      .expect(201);

    const pushedNotif = await notifPromise;
    expect(pushedNotif.userId).toBe(managerAId);
    expect(pushedNotif.title).toBe('Dinner Briefing');

    const inboxRes = await request(app.getHttpServer() as App)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);
    const inboxData = (
      inboxRes.body as {
        data: { items: Array<{ id: string; isRead: boolean }>; unreadCount: number };
      }
    ).data;
    expect(inboxData.unreadCount).toBe(1);

    const notifId = inboxData.items[0]?.id ?? '';
    await request(app.getHttpServer() as App)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);

    await request(app.getHttpServer() as App)
      .delete(`/api/v1/notifications/${notifId}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);

    // 6. Platform suspend/reactivate, system health, and cross-business audit log
    const healthRes = await request(app.getHttpServer() as App)
      .get('/api/v1/platform/health/system')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(
      (healthRes.body as { data: { status: string; checks: { database: { status: string } } } })
        .data.checks.database.status,
    ).toBe('up');

    const suspendRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/platform/businesses/${bizBId}/suspend`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Compliance check' })
      .expect(200);
    expect((suspendRes.body as { data: { status: BusinessStatus } }).data.status).toBe(
      BusinessStatus.SUSPENDED,
    );

    const reactivateRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/platform/businesses/${bizBId}/reactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Resolved' })
      .expect(200);
    expect((reactivateRes.body as { data: { status: BusinessStatus } }).data.status).toBe(
      BusinessStatus.ACTIVE,
    );

    const auditRes = await request(app.getHttpServer() as App)
      .get('/api/v1/platform/audit-logs')
      .query({ businessId: bizBId })
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect((auditRes.body as { data: { total: number } }).data.total).toBeGreaterThanOrEqual(2);
  });
});
