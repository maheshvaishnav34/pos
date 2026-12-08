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
  Prisma,
  ReservationStatus,
  RoleScope,
  TableStatus,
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

interface MemFloorSection {
  id: string;
  outletId: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemTable {
  id: string;
  outletId: string;
  sectionId: string;
  tableNumber: string;
  displayName: string | null;
  capacity: number;
  minCapacity: number;
  status: TableStatus;
  shape: string | null;
  positionX: number | null;
  positionY: number | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemReservation {
  id: string;
  outletId: string;
  tableId: string | null;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  partySize: number;
  scheduledAt: Date;
  expectedDurationMinutes: number;
  status: ReservationStatus;
  depositAmount: Prisma.Decimal | null;
  depositPaid: boolean;
  specialRequest: string | null;
  internalNotes: string | null;
  confirmedAt: Date | null;
  seatedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  noShowAt: Date | null;
  waitlistPosition: number | null;
  assignedCaptainId: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

class InMemoryTablesPrisma {
  businesses: Array<{
    id: string;
    name: string;
    code: string;
    status: BusinessStatus;
    isActive: boolean;
  }> = [];
  outlets: Array<{
    id: string;
    businessId: string;
    name: string;
    code: string;
    status: OutletStatus;
    isActive: boolean;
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

  floorSections: MemFloorSection[] = [];
  tables: MemTable[] = [];
  reservations: MemReservation[] = [];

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

  private hydrateSection(sec: MemFloorSection) {
    return {
      ...sec,
      _count: {
        tables: this.tables.filter((t) => t.sectionId === sec.id).length,
      },
    };
  }

  private hydrateTable(t: MemTable) {
    const section = this.floorSections.find((s) => s.id === t.sectionId);
    const activeReservations = this.reservations.filter(
      (r) =>
        r.tableId === t.id &&
        (r.status === ReservationStatus.PENDING ||
          r.status === ReservationStatus.CONFIRMED ||
          r.status === ReservationStatus.SEATED),
    );
    return {
      ...t,
      ...(section
        ? { section: { id: section.id, name: section.name, sortOrder: section.sortOrder } }
        : {}),
      reservations: activeReservations.slice(0, 1),
    };
  }

  private hydrateReservation(r: MemReservation) {
    const table = r.tableId ? (this.tables.find((t) => t.id === r.tableId) ?? null) : null;
    const captain = r.assignedCaptainId
      ? (this.users.find((u) => u.id === r.assignedCaptainId) ?? null)
      : null;
    return {
      ...r,
      table: table
        ? {
            id: table.id,
            tableNumber: table.tableNumber,
            displayName: table.displayName,
            capacity: table.capacity,
            status: table.status,
            sectionId: table.sectionId,
          }
        : null,
      assignedCaptain: captain
        ? { id: captain.id, name: captain.name, username: captain.username }
        : null,
    };
  }

  asPrismaService() {
    const tx = {
      checkHealth: vi.fn().mockResolvedValue({ status: 'up', responseTimeMs: 1.0 }),
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      outlet: {
        findUnique: ({ where }: { where: { id: string } }) =>
          Promise.resolve(this.outlets.find((o) => o.id === where.id) ?? null),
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
          const u = this.users.find((x) => x.id === where.id);
          if (!u) throw new Error('User not found');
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
        findFirst: ({
          where,
        }: {
          where?: { id?: string | { not?: string }; outletId?: string; name?: { equals?: string } };
        } = {}) => {
          const found = this.floorSections.find((s) => {
            if (where?.outletId && s.outletId !== where.outletId) return false;
            if (typeof where?.id === 'string' && s.id !== where.id) return false;
            if (typeof where?.id === 'object' && where.id?.not && s.id === where.id.not) {
              return false;
            }
            if (where?.name?.equals && s.name.toLowerCase() !== where.name.equals.toLowerCase()) {
              return false;
            }
            return true;
          });
          return Promise.resolve(found ? this.hydrateSection(found) : null);
        },
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.floorSections
              .filter((s) => !where?.outletId || s.outletId === where.outletId)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((s) => this.hydrateSection(s)),
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const sec: MemFloorSection = {
            id: randomUUID(),
            outletId: String(data.outletId),
            name: String(data.name),
            description: (data.description as string | null) ?? null,
            sortOrder: Number(data.sortOrder ?? 0),
            isActive: data.isActive !== false,
            createdAt: now,
            updatedAt: now,
          };
          this.floorSections.push(sec);
          return Promise.resolve(this.hydrateSection(sec));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const sec = this.floorSections.find((s) => s.id === where.id)!;
          Object.assign(sec, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateSection(sec));
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = this.floorSections.findIndex((s) => s.id === where.id);
          const [removed] = this.floorSections.splice(idx, 1);
          return Promise.resolve(removed);
        },
      },
      table: {
        findFirst: ({
          where,
        }: {
          where?: {
            id?: string | { not?: string };
            outletId?: string;
            tableNumber?: { equals?: string };
          };
        } = {}) => {
          const found = this.tables.find((t) => {
            if (where?.outletId && t.outletId !== where.outletId) return false;
            if (typeof where?.id === 'string' && t.id !== where.id) return false;
            if (typeof where?.id === 'object' && where.id?.not && t.id === where.id.not) {
              return false;
            }
            if (
              where?.tableNumber?.equals &&
              t.tableNumber.toLowerCase() !== where.tableNumber.equals.toLowerCase()
            ) {
              return false;
            }
            return true;
          });
          return Promise.resolve(found ? this.hydrateTable(found) : null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const found = this.tables.find((t) => t.id === where.id) ?? null;
          return Promise.resolve(found ? this.hydrateTable(found) : null);
        },
        findMany: ({
          where,
        }: { where?: { outletId?: string; sectionId?: string; status?: TableStatus } } = {}) => {
          const list = this.tables.filter((t) => {
            if (where?.outletId && t.outletId !== where.outletId) return false;
            if (where?.sectionId && t.sectionId !== where.sectionId) return false;
            if (where?.status && t.status !== where.status) return false;
            return true;
          });
          return Promise.resolve(list.map((t) => this.hydrateTable(t)));
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const created: MemTable = {
            id: randomUUID(),
            outletId: String(data.outletId),
            sectionId: String(data.sectionId),
            tableNumber: String(data.tableNumber),
            displayName: (data.displayName as string | null) ?? null,
            capacity: Number(data.capacity),
            minCapacity: Number(data.minCapacity ?? 1),
            status: (data.status as TableStatus) ?? TableStatus.AVAILABLE,
            shape: (data.shape as string | null) ?? null,
            positionX: (data.positionX as number | null) ?? null,
            positionY: (data.positionY as number | null) ?? null,
            isActive: data.isActive !== false,
            createdAt: now,
            updatedAt: now,
          };
          this.tables.push(created);
          return Promise.resolve(this.hydrateTable(created));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const t = this.tables.find((x) => x.id === where.id)!;
          Object.assign(t, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateTable(t));
        },
        count: ({ where }: { where?: { outletId?: string; sectionId?: string } } = {}) =>
          Promise.resolve(
            this.tables.filter(
              (t) =>
                (!where?.outletId || t.outletId === where.outletId) &&
                (!where?.sectionId || t.sectionId === where.sectionId),
            ).length,
          ),
      },
      reservation: {
        findFirst: ({ where }: { where?: { id?: string; outletId?: string } } = {}) => {
          const found = this.reservations.find(
            (r) =>
              (!where?.id || r.id === where.id) &&
              (!where?.outletId || r.outletId === where.outletId),
          );
          return Promise.resolve(found ? this.hydrateReservation(found) : null);
        },
        findMany: ({
          where,
          orderBy,
        }: {
          where?: {
            outletId?: string;
            tableId?: string;
            id?: { not?: string };
            status?: ReservationStatus | { in?: ReservationStatus[] };
            waitlistPosition?: { not?: null };
          };
          orderBy?: Array<{ waitlistPosition?: 'asc' | 'desc' }>;
        } = {}) => {
          const filtered = this.reservations.filter((r) => {
            if (where?.outletId && r.outletId !== where.outletId) return false;
            if (where?.tableId && r.tableId !== where.tableId) return false;
            if (where?.id?.not && r.id === where.id.not) return false;
            if (where?.waitlistPosition?.not === null && r.waitlistPosition === null) return false;
            if (typeof where?.status === 'string' && r.status !== where.status) return false;
            if (
              typeof where?.status === 'object' &&
              where.status?.in &&
              !where.status.in.includes(r.status)
            ) {
              return false;
            }
            return true;
          });
          if (orderBy?.some((o) => o.waitlistPosition === 'asc')) {
            filtered.sort((a, b) => (a.waitlistPosition ?? 9999) - (b.waitlistPosition ?? 9999));
          }
          return Promise.resolve(filtered.map((r) => this.hydrateReservation(r)));
        },
        count: ({ where }: { where?: { outletId?: string; tableId?: string } } = {}) =>
          Promise.resolve(
            this.reservations.filter(
              (r) =>
                (!where?.outletId || r.outletId === where.outletId) &&
                (!where?.tableId || r.tableId === where.tableId),
            ).length,
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const created: MemReservation = {
            id: randomUUID(),
            outletId: String(data.outletId),
            tableId: (data.tableId as string | null) ?? null,
            guestName: String(data.guestName),
            guestPhone: String(data.guestPhone),
            guestEmail: (data.guestEmail as string | null) ?? null,
            partySize: Number(data.partySize),
            scheduledAt: data.scheduledAt as Date,
            expectedDurationMinutes: Number(data.expectedDurationMinutes ?? 90),
            status: (data.status as ReservationStatus) ?? ReservationStatus.PENDING,
            depositAmount: (data.depositAmount as Prisma.Decimal | null) ?? null,
            depositPaid: Boolean(data.depositPaid ?? false),
            specialRequest: (data.specialRequest as string | null) ?? null,
            internalNotes: (data.internalNotes as string | null) ?? null,
            confirmedAt: null,
            seatedAt: null,
            completedAt: null,
            cancelledAt: null,
            cancelReason: null,
            noShowAt: null,
            waitlistPosition: (data.waitlistPosition as number | null) ?? null,
            assignedCaptainId: (data.assignedCaptainId as string | null) ?? null,
            createdById: (data.createdById as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.reservations.push(created);
          return Promise.resolve(this.hydrateReservation(created));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const r = this.reservations.find((x) => x.id === where.id)!;
          Object.assign(r, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateReservation(r));
        },
      },
    };

    return {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    };
  }
}

describe('Table & Reservation Management APIs (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryTablesPrisma;

  const businessAId = '11100000-0000-4000-8000-000000000011';
  const businessBId = '11100000-0000-4000-8000-000000000012';
  const outletA1Id = '22200000-0000-4000-8000-000000000011';
  const managerA1Id = '33300000-0000-4000-8000-000000000011';
  const cashierA1Id = '33300000-0000-4000-8000-000000000012';
  const ownerBId = '33300000-0000-4000-8000-000000000013';

  let managerToken: string;
  let cashierToken: string;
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
    store = new InMemoryTablesPrisma();
    const permIdByCode = new Map<string, string>();
    const roleIdByCode = new Map<string, string>();

    store.businesses.push(
      {
        id: businessAId,
        name: 'Spice Garden Group',
        code: 'SPICE_A',
        status: BusinessStatus.ACTIVE,
        isActive: true,
      },
      {
        id: businessBId,
        name: 'Ocean Bistro Group',
        code: 'OCEAN_B',
        status: BusinessStatus.ACTIVE,
        isActive: true,
      },
    );

    store.outlets.push({
      id: outletA1Id,
      businessId: businessAId,
      name: 'Indiranagar Branch',
      code: 'SA_1',
      status: OutletStatus.ACTIVE,
      isActive: true,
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

    const pwdHash = await hashPassword('TestPass@123');
    store.users.push(
      {
        id: managerA1Id,
        name: 'Manager A1',
        email: 'mgra1@tables.test',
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
        email: 'casha1@tables.test',
        username: 'casha1',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: ownerBId,
        name: 'Owner B',
        email: 'ownerb@tables.test',
        username: 'ownerb',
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
      { userId: ownerBId, businessId: businessBId, isOwner: true, isActive: true },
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

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    app.use(helmet());
    app.use(cookieParser());
    const cfg = app.get<AppConfig>(appConfig.KEY);
    app.setGlobalPrefix(cfg.apiPrefix);
    app.useGlobalPipes(createGlobalValidationPipe());
    setupSwagger(app, cfg);
    await app.init();

    managerToken = await loginAs('mgra1@tables.test', '10.70.0.1');
    cashierToken = await loginAs('casha1@tables.test', '10.70.0.2');
    otherOwnerToken = await loginAs('ownerb@tables.test', '10.70.0.3');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('executes full section -> table -> reservation -> seat -> 409 occupied guard -> complete lifecycle', async () => {
    // 1. Create floor section
    const secRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/sections`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Main Dining Hall', sortOrder: 1 })
      .expect(201);
    const sectionId = (secRes.body as { data: { id: string } }).data.id;

    // Cashier lacks tables.manage -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/tables`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ sectionId, tableNumber: 'T-99', capacity: 2 })
      .expect(403);

    // Cross-business owner blocked -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/tables`)
      .set('Authorization', `Bearer ${otherOwnerToken}`)
      .expect(403);

    // 2. Create table -> AVAILABLE
    const tableRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/tables`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ sectionId, tableNumber: 'T-01', displayName: 'Window 4-Top', capacity: 4 })
      .expect(201);
    const tableBody = (tableRes.body as { data: { id: string; status: TableStatus } }).data;
    expect(tableBody.status).toBe(TableStatus.AVAILABLE);

    // 3. Create reservation -> PENDING
    const res1 = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/reservations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        tableId: tableBody.id,
        guestName: 'Ananya Verma',
        guestPhone: '+919876543210',
        partySize: 4,
        scheduledAt: '2026-12-01T19:00:00.000Z',
        depositAmount: '500.00',
        depositPaid: true,
      })
      .expect(201);
    const res1Data = (res1.body as { data: { id: string; status: ReservationStatus } }).data;
    expect(res1Data.status).toBe(ReservationStatus.PENDING);

    // Also create a waitlist entry (unassigned table) -> /waitlist endpoint works cleanly
    const waitRes = await request(app.getHttpServer())
      .post(`/api/v1/outlets/${outletA1Id}/reservations`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        guestName: 'Kabir Walkin',
        guestPhone: '+919811112222',
        partySize: 2,
        scheduledAt: '2026-12-01T19:10:00.000Z',
        waitlistPosition: 1,
      })
      .expect(201);
    const waitResId = (waitRes.body as { data: { id: string } }).data.id;

    const waitlistList = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/reservations/waitlist`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect((waitlistList.body as { data: Array<{ id: string }> }).data[0]?.id).toBe(waitResId);

    // 4. Confirm reservation 1 -> CONFIRMED
    const confirmRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/reservations/${res1Data.id}/confirm`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    expect((confirmRes.body as { data: { status: ReservationStatus } }).data.status).toBe(
      ReservationStatus.CONFIRMED,
    );

    // 5. Seat reservation 1 -> SEATED and table becomes OCCUPIED
    const seatRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/reservations/${res1Data.id}/seat`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({})
      .expect(200);
    expect((seatRes.body as { data: { status: ReservationStatus } }).data.status).toBe(
      ReservationStatus.SEATED,
    );

    const tablesWhileSeated = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/tables`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect(
      (tablesWhileSeated.body as { data: Array<{ status: TableStatus }> }).data[0]?.status,
    ).toBe(TableStatus.OCCUPIED);

    // 6. Attempt to seat waitlist guest onto OCCUPIED table -> 409 Conflict
    await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/reservations/${waitResId}/seat`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ tableId: tableBody.id })
      .expect(409);

    // 7. Complete reservation 1 -> COMPLETED and table transitions to CLEANING
    const completeRes = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/reservations/${res1Data.id}/complete`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({})
      .expect(200);
    expect((completeRes.body as { data: { status: ReservationStatus } }).data.status).toBe(
      ReservationStatus.COMPLETED,
    );

    const tablesAfterComplete = await request(app.getHttpServer())
      .get(`/api/v1/outlets/${outletA1Id}/tables`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);
    expect(
      (tablesAfterComplete.body as { data: Array<{ status: TableStatus }> }).data[0]?.status,
    ).toBe(TableStatus.CLEANING);

    // 8. Mark table AVAILABLE again
    const resetTable = await request(app.getHttpServer())
      .patch(`/api/v1/outlets/${outletA1Id}/tables/${tableBody.id}/status`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ status: TableStatus.AVAILABLE })
      .expect(200);
    expect((resetTable.body as { data: { status: TableStatus } }).data.status).toBe(
      TableStatus.AVAILABLE,
    );
  });
});
