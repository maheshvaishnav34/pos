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
  OutletStatus,
  RoleScope,
  UserStatus,
} from '../src/generated/prisma/enums.js';
import {
  MENU_ANALYTICS_PORT,
  ORDER_ANALYTICS_PORT,
  PAYMENT_ANALYTICS_PORT,
  type AnalyticsScopeFilter,
  type MenuAnalyticsPort,
  type OrderAnalyticsPort,
  type PaymentAnalyticsPort,
} from '../src/modules/dashboard/interfaces/analytics-source.interface.js';
import { DashboardCacheService } from '../src/modules/dashboard/services/dashboard-cache.service.js';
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

interface DbBusiness {
  id: string;
  name: string;
  code: string;
  status: BusinessStatus;
  isActive: boolean;
  createdAt: Date;
}

interface DbOutlet {
  id: string;
  businessId: string;
  name: string;
  code: string;
  status: OutletStatus;
  isActive: boolean;
  city: string | null;
  timezone: string | null;
  createdAt: Date;
}

interface FixtureOrder {
  id: string;
  orderNumber: string;
  businessId: string;
  outletId: string;
  outletName: string;
  status: 'COMPLETED' | 'PENDING' | 'CANCELLED';
  grossAmount: number;
  discountAmount: number;
  taxAmount: number;
  netAmount: number;
  localDate: string;
  createdAt: Date;
}

class InMemoryDashboardPrisma {
  businesses: DbBusiness[] = [];
  businessSettings: Array<{ businessId: string; defaultCurrency: string; timezone: string }> = [];
  outlets: DbOutlet[] = [];
  outletSettings: Array<{ outletId: string; timezone: string }> = [];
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

  private hydrateBusiness(b: DbBusiness) {
    return {
      ...b,
      settings: this.businessSettings.find((s) => s.businessId === b.id) ?? null,
      outlets: this.outlets
        .filter((o) => o.businessId === b.id)
        .map((o) => ({
          ...o,
          settings: this.outletSettings.find((s) => s.outletId === o.id) ?? null,
        })),
    };
  }

  private hydrateOutlet(o: DbOutlet) {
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

  private filterOutletsByWhere(where: Record<string, unknown> | undefined): DbOutlet[] {
    if (!where) return [...this.outlets];
    return this.outlets.filter((o) => {
      if (Array.isArray(where.OR)) {
        const anyMatch = where.OR.some((clause) => {
          const c = clause as { businessId?: { in?: string[] }; id?: { in?: string[] } };
          if (c.businessId?.in && c.businessId.in.includes(o.businessId)) return true;
          if (c.id?.in && c.id.in.includes(o.id)) return true;
          return false;
        });
        if (!anyMatch) return false;
      }
      if (typeof where.businessId === 'string' && o.businessId !== where.businessId) return false;
      if (
        where.id &&
        typeof where.id === 'object' &&
        Array.isArray((where.id as { in?: string[] }).in)
      ) {
        if (!(where.id as { in: string[] }).in.includes(o.id)) return false;
      }
      return true;
    });
  }

  asPrismaService() {
    const tx = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      business: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const b = this.businesses.find((item) => item.id === where.id);
          return Promise.resolve(b ? this.hydrateBusiness(b) : null);
        },
        findMany: ({ where }: { where?: { id?: { in?: string[] } } } = {}) => {
          const list = where?.id?.in
            ? this.businesses.filter((b) => where.id!.in!.includes(b.id))
            : this.businesses;
          return Promise.resolve(list.map((b) => this.hydrateBusiness(b)));
        },
      },
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) => {
          const o = this.outlets.find((item) => item.id === where.id);
          return Promise.resolve(o ? this.hydrateOutlet(o) : null);
        },
        findMany: ({ where }: { where?: Record<string, unknown> } = {}) =>
          Promise.resolve(this.filterOutletsByWhere(where).map((o) => this.hydrateOutlet(o))),
      },
      user: {
        findUnique: ({ where }: { where: { id?: string; email?: string; username?: string } }) => {
          const u = this.users.find(
            (item) =>
              (where.id && item.id === where.id) ||
              (where.email && item.email === where.email) ||
              (where.username && item.username === where.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        findFirst: ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; username?: string }> };
        }) => {
          const u = this.users.find((item) =>
            where.OR?.some((c) => c.email === item.email || c.username === item.username),
          );
          return Promise.resolve(u ? this.hydrateUser(u) : null);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const u = this.users.find((item) => item.id === where.id);
          if (!u) throw new Error('User not found');
          Object.assign(u, data);
          return Promise.resolve(this.hydrateUser(u));
        },
      },
      refreshToken: {
        create: ({
          data,
        }: {
          data: {
            id?: string;
            userId: string;
            familyId: string;
            tokenHash: string;
            expiresAt: Date;
          };
        }) => {
          const rt = {
            id: data.id ?? randomUUID(),
            userId: data.userId,
            familyId: data.familyId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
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
    };

    return {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    };
  }
}

describe('Dashboard & Analytics APIs (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryDashboardPrisma;
  let fixtureOrders: FixtureOrder[];
  let sourcesEnabled = false;

  const businessAId = '11100000-0000-4000-8000-000000000001';
  const businessBId = '11100000-0000-4000-8000-000000000002';
  const outletA1Id = '22200000-0000-4000-8000-000000000001';
  const outletA2Id = '22200000-0000-4000-8000-000000000002';
  const outletB1Id = '22200000-0000-4000-8000-000000000003';

  const ownerAId = '33300000-0000-4000-8000-000000000001';
  const managerA1Id = '33300000-0000-4000-8000-000000000002';
  const cashierA1Id = '33300000-0000-4000-8000-000000000003';

  let ownerAToken: string;
  let managerAToken: string;
  let cashierAToken: string;

  async function loginAs(identifier: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier, password: 'TestPass@123' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  function filterOrders(filter: AnalyticsScopeFilter): FixtureOrder[] {
    return fixtureOrders.filter(
      (o) =>
        filter.businessIds.includes(o.businessId) &&
        filter.outletIds.includes(o.outletId) &&
        o.createdAt >= filter.startDate &&
        o.createdAt <= filter.endDate,
    );
  }

  beforeAll(async () => {
    store = new InMemoryDashboardPrisma();
    const now = new Date();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        code: 'SPICE_A',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
      },
      {
        id: businessBId,
        name: 'Ocean Grill Group',
        code: 'OCEAN_B',
        status: BusinessStatus.ACTIVE,
        isActive: true,
        createdAt: now,
      },
    );
    store.businessSettings.push(
      { businessId: businessAId, defaultCurrency: 'INR', timezone: 'Asia/Kolkata' },
      { businessId: businessBId, defaultCurrency: 'USD', timezone: 'America/New_York' },
    );

    store.outlets.push(
      {
        id: outletA1Id,
        businessId: businessAId,
        name: 'Spice Downtown',
        code: 'SA_1',
        status: OutletStatus.ACTIVE,
        isActive: true,
        city: 'Bengaluru',
        timezone: 'Asia/Kolkata',
        createdAt: now,
      },
      {
        id: outletA2Id,
        businessId: businessAId,
        name: 'Spice Airport',
        code: 'SA_2',
        status: OutletStatus.ACTIVE,
        isActive: true,
        city: 'Bengaluru',
        timezone: 'Asia/Kolkata',
        createdAt: now,
      },
      {
        id: outletB1Id,
        businessId: businessBId,
        name: 'Ocean Pier',
        code: 'OB_1',
        status: OutletStatus.ACTIVE,
        isActive: true,
        city: 'New York',
        timezone: 'America/New_York',
        createdAt: now,
      },
    );
    store.outletSettings.push(
      { outletId: outletA1Id, timezone: 'Asia/Kolkata' },
      { outletId: outletA2Id, timezone: 'Asia/Kolkata' },
      { outletId: outletB1Id, timezone: 'America/New_York' },
    );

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

    const pwdHash = await hashPassword('TestPass@123');
    store.users.push(
      {
        id: ownerAId,
        name: 'Owner A',
        email: 'ownera@dash.test',
        username: 'ownera',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: managerA1Id,
        name: 'Manager A1',
        email: 'mgra1@dash.test',
        username: 'mgra1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: cashierA1Id,
        name: 'Cashier A1',
        email: 'casha1@dash.test',
        username: 'casha1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );

    store.businessUsers.push(
      { userId: ownerAId, businessId: businessAId, isOwner: true, isActive: true },
      { userId: managerA1Id, businessId: businessAId, isOwner: false, isActive: true },
      { userId: cashierA1Id, businessId: businessAId, isOwner: false, isActive: true },
    );

    store.userOutletAccess.push(
      { userId: managerA1Id, outletId: outletA1Id, isActive: true },
      { userId: cashierA1Id, outletId: outletA1Id, isActive: true },
    );

    store.userRoles.push(
      {
        userId: ownerAId,
        roleId: roleIdByCode.get('BUSINESS_OWNER')!,
        businessId: businessAId,
        outletId: null,
      },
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

    fixtureOrders = [
      {
        id: '44400000-0000-4000-8000-000000000001',
        orderNumber: 'ORD-A1-01',
        businessId: businessAId,
        outletId: outletA1Id,
        outletName: 'Spice Downtown',
        status: 'COMPLETED',
        grossAmount: 1000,
        discountAmount: 100,
        taxAmount: 45,
        netAmount: 945,
        localDate: '2026-11-27',
        createdAt: new Date('2026-11-27T06:00:00.000Z'),
      },
      {
        id: '44400000-0000-4000-8000-000000000002',
        orderNumber: 'ORD-A2-01',
        businessId: businessAId,
        outletId: outletA2Id,
        outletName: 'Spice Airport',
        status: 'COMPLETED',
        grossAmount: 2000,
        discountAmount: 0,
        taxAmount: 100,
        netAmount: 2100,
        localDate: '2026-11-27',
        createdAt: new Date('2026-11-27T07:00:00.000Z'),
      },
      {
        id: '44400000-0000-4000-8000-000000000003',
        orderNumber: 'ORD-B1-01',
        businessId: businessBId,
        outletId: outletB1Id,
        outletName: 'Ocean Pier',
        status: 'COMPLETED',
        grossAmount: 9999,
        discountAmount: 0,
        taxAmount: 500,
        netAmount: 10499,
        localDate: '2026-11-27',
        createdAt: new Date('2026-11-27T08:00:00.000Z'),
      },
    ];

    const orderPortDouble: OrderAnalyticsPort = {
      isAvailable: () => sourcesEnabled,
      getSummaryMetrics: (filter) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        const list = filterOrders(filter);
        const completed = list.filter((o) => o.status === 'COMPLETED');
        return Promise.resolve({
          totalSales: completed.reduce((s, o) => s + o.netAmount, 0),
          grossSales: completed.reduce((s, o) => s + o.grossAmount, 0),
          netSales: completed.reduce((s, o) => s + o.netAmount - o.taxAmount, 0),
          totalOrders: list.length,
          completedOrders: completed.length,
          pendingOrders: list.filter((o) => o.status === 'PENDING').length,
          cancelledOrders: list.filter((o) => o.status === 'CANCELLED').length,
          totalTaxCollected: completed.reduce((s, o) => s + o.taxAmount, 0),
        });
      },
      getDailySalesBuckets: (filter) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        const byDate = new Map<string, { sales: number; orderCount: number }>();
        for (const o of filterOrders(filter)) {
          const cur = byDate.get(o.localDate) ?? { sales: 0, orderCount: 0 };
          cur.sales += o.netAmount;
          cur.orderCount += 1;
          byDate.set(o.localDate, cur);
        }
        return Promise.resolve(
          Array.from(byDate.entries()).map(([localDate, vals]) => ({ localDate, ...vals })),
        );
      },
      getOrderStatusBreakdown: (filter) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        const counts = new Map<string, number>();
        for (const o of filterOrders(filter)) {
          counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
        }
        return Promise.resolve(
          Array.from(counts.entries()).map(([status, count]) => ({ status, count })),
        );
      },
      getOutletSalesAggregates: (filter) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        const byOutlet = new Map<string, { sales: number; orderCount: number }>();
        for (const o of filterOrders(filter)) {
          const cur = byOutlet.get(o.outletId) ?? { sales: 0, orderCount: 0 };
          cur.sales += o.netAmount;
          cur.orderCount += 1;
          byOutlet.set(o.outletId, cur);
        }
        return Promise.resolve(
          Array.from(byOutlet.entries()).map(([outletId, vals]) => ({ outletId, ...vals })),
        );
      },
      getRecentOrders: (query) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        let list = filterOrders(query);
        if (query.status) {
          list = list.filter((o) => o.status === query.status);
        }
        const start = (query.page - 1) * query.limit;
        return Promise.resolve({
          total: list.length,
          items: list.slice(start, start + query.limit).map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            businessId: o.businessId,
            outletId: o.outletId,
            outletName: o.outletName,
            status: o.status,
            totalAmount: o.netAmount,
            taxAmount: o.taxAmount,
            discountAmount: o.discountAmount,
            paymentStatus: 'PAID',
            createdAt: o.createdAt,
          })),
        });
      },
    };

    const paymentPortDouble: PaymentAnalyticsPort = {
      isAvailable: () => sourcesEnabled,
      getRevenueMetrics: (filter) => {
        if (!sourcesEnabled) return Promise.resolve(null);
        const list = filterOrders(filter);
        const gross = list.reduce((s, o) => s + o.grossAmount, 0);
        const disc = list.reduce((s, o) => s + o.discountAmount, 0);
        const tax = list.reduce((s, o) => s + o.taxAmount, 0);
        const net = gross - disc;
        return Promise.resolve({
          grossSales: gross,
          discounts: disc,
          taxes: tax,
          refunds: 0,
          netSales: net,
          paymentMethodBreakdown:
            net > 0 ? [{ method: 'UPI', amount: net, transactionCount: list.length }] : [],
        });
      },
    };

    const menuPortDouble: MenuAnalyticsPort = {
      isAvailable: () => sourcesEnabled,
      getTopProducts: () => Promise.resolve(sourcesEnabled ? [] : null),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.asPrismaService())
      .overrideProvider(ORDER_ANALYTICS_PORT)
      .useValue(orderPortDouble)
      .overrideProvider(PAYMENT_ANALYTICS_PORT)
      .useValue(paymentPortDouble)
      .overrideProvider(MENU_ANALYTICS_PORT)
      .useValue(menuPortDouble)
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
    ownerAToken = await loginAs('ownera', '10.40.0.1');
    managerAToken = await loginAs('mgra1', '10.40.0.2');
    cashierAToken = await loginAs('casha1', '10.40.0.3');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('blocks cashiers from all dashboard endpoints and rejects cross-business / unassigned outlet access', async () => {
    for (const path of [
      '/api/v1/dashboard/summary',
      '/api/v1/dashboard/sales',
      '/api/v1/dashboard/orders',
      '/api/v1/dashboard/revenue',
      '/api/v1/dashboard/outlets',
      '/api/v1/dashboard/recent-orders',
      '/api/v1/dashboard/top-products',
      '/api/v1/dashboard/comparison',
    ]) {
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${cashierAToken}`)
        .expect(403);
    }

    // Owner A cannot query Business B or Outlet B1
    await request(app.getHttpServer())
      .get(`/api/v1/dashboard/summary?businessId=${businessBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/dashboard/outlets?outletId=${outletB1Id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(403);

    // Manager A1 (outlet A1 only) cannot query Outlet A2
    await request(app.getHttpServer())
      .get(`/api/v1/dashboard/summary?outletId=${outletA2Id}`)
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(403);
  });

  it('returns honest non-fabricated summary & dependency notices when future modules are not yet connected', async () => {
    sourcesEnabled = false;

    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?period=TODAY')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);

    const body = res.body as {
      data: {
        metrics: { activeOutlets: number; totalSales: number | null; totalOrders: number | null };
        dependencies: Array<{ module: string; status: string }>;
      };
    };
    expect(body.data.metrics.activeOutlets).toBe(2);
    expect(body.data.metrics.totalSales).toBeNull();
    expect(body.data.metrics.totalOrders).toBeNull();
    expect(body.data.dependencies.find((d) => d.module === 'orders')?.status).toBe(
      'NOT_IMPLEMENTED',
    );

    // Invalid date range returns 400
    await request(app.getHttpServer())
      .get('/api/v1/dashboard/sales?startDate=2026-11-10&endDate=2026-11-01')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(400);
  });

  it('isolates manager vs owner analytics and cache entries when analytics sources are enabled', async () => {
    sourcesEnabled = true;
    await app.get(DashboardCacheService).clearAll();

    const ownerSummaryRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?startDate=2026-11-27&endDate=2026-11-27')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);

    const ownerSummary = (
      ownerSummaryRes.body as {
        data: { metrics: { totalSales: number; totalOrders: number; activeOutlets: number } };
      }
    ).data.metrics;
    // Owner A sees Outlet A1 (945) + Outlet A2 (2100) = 3045, NEVER Outlet B1 (10499)
    expect(ownerSummary.totalSales).toBe(3045);
    expect(ownerSummary.totalOrders).toBe(2);
    expect(ownerSummary.activeOutlets).toBe(2);

    // Manager A1 requesting right after Owner A MUST NOT hit Owner A's cache!
    const mgrSummaryRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?startDate=2026-11-27&endDate=2026-11-27')
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);

    const mgrSummary = (
      mgrSummaryRes.body as {
        data: { metrics: { totalSales: number; totalOrders: number; activeOutlets: number } };
      }
    ).data.metrics;
    // Manager A1 sees ONLY Outlet A1 (945)
    expect(mgrSummary.totalSales).toBe(945);
    expect(mgrSummary.totalOrders).toBe(1);
    expect(mgrSummary.activeOutlets).toBe(1);

    // Manager A1 /dashboard/outlets returns ONLY Outlet A1
    const mgrOutletsRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/outlets?startDate=2026-11-27&endDate=2026-11-27')
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);
    const mgrOutletIds = (
      mgrOutletsRes.body as { data: { outlets: Array<{ outletId: string }> } }
    ).data.outlets.map((o) => o.outletId);
    expect(mgrOutletIds).toEqual([outletA1Id]);

    // Recent orders & revenue respect tenant/outlet scope
    const recentRes = await request(app.getHttpServer())
      .get(
        '/api/v1/dashboard/recent-orders?startDate=2026-11-27&endDate=2026-11-27&page=1&limit=10',
      )
      .set('Authorization', `Bearer ${managerAToken}`)
      .expect(200);
    expect(
      (recentRes.body as { data: { items: Array<{ outletId: string }> } }).data.items,
    ).toHaveLength(1);
    expect(
      (recentRes.body as { data: { items: Array<{ outletId: string }> } }).data.items[0].outletId,
    ).toBe(outletA1Id);

    const revRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/revenue?startDate=2026-11-27&endDate=2026-11-27')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(
      (revRes.body as { data: { metrics: { grossSales: number } } }).data.metrics.grossSales,
    ).toBe(3000);

    // Verify Swagger OpenAPI includes all Dashboard endpoints
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys((swaggerRes.body as { paths: Record<string, unknown> }).paths);
    expect(paths).toContain('/api/v1/dashboard/summary');
    expect(paths).toContain('/api/v1/dashboard/sales');
    expect(paths).toContain('/api/v1/dashboard/orders');
    expect(paths).toContain('/api/v1/dashboard/revenue');
    expect(paths).toContain('/api/v1/dashboard/outlets');
    expect(paths).toContain('/api/v1/dashboard/recent-orders');
    expect(paths).toContain('/api/v1/dashboard/top-products');
    expect(paths).toContain('/api/v1/dashboard/comparison');
  });
});
