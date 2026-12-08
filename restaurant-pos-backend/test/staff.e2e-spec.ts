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
  AttendanceStatus,
  BusinessStatus,
  DayOfWeek,
  EmploymentType,
  LeaveStatus,
  OutletOperationalStatus,
  OutletStatus,
  Prisma,
  RoleScope,
  ShiftType,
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

interface MemWorkSchedule {
  id: string;
  outletId: string;
  name: string;
  shiftType: ShiftType;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  daysOfWeek: DayOfWeek[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemStaffProfile {
  id: string;
  userId: string;
  outletId: string;
  workScheduleId: string | null;
  employeeCode: string;
  designation: string;
  department: string | null;
  employmentType: EmploymentType;
  joiningDate: Date;
  relievingDate: Date | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  bankAccountNumber: string | null;
  ifscCode: string | null;
  panNumber: string | null;
  aadhaarLast4: string | null;
  monthlySalary: Prisma.Decimal | null;
  hourlyRate: Prisma.Decimal | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemStaffAttendance {
  id: string;
  staffProfileId: string;
  outletId: string;
  workScheduleId: string | null;
  attendanceDate: Date;
  status: AttendanceStatus;
  checkInTime: Date | null;
  checkOutTime: Date | null;
  breakMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  notes: string | null;
  recordedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemLeaveRequest {
  id: string;
  staffProfileId: string;
  outletId: string;
  fromDate: Date;
  toDate: Date;
  leaveType: string;
  reason: string;
  status: LeaveStatus;
  approvedById: string | null;
  approvalNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

class InMemoryStaffPrisma {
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
    timezone: string;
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

  workSchedules: MemWorkSchedule[] = [];
  staffProfiles: MemStaffProfile[] = [];
  staffAttendances: MemStaffAttendance[] = [];
  leaveRequests: MemLeaveRequest[] = [];
  cashierShifts: Array<{ id: string; outletId: string; cashierId: string; openedAt: Date }> = [];

  private hydrateUser(u: InMemoryStaffPrisma['users'][number]) {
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

  private hydrateStaffProfile(p: MemStaffProfile) {
    const user = this.users.find((u) => u.id === p.userId)!;
    const outlet = this.outlets.find((o) => o.id === p.outletId)!;
    const workSchedule = p.workScheduleId
      ? (this.workSchedules.find((w) => w.id === p.workScheduleId) ?? null)
      : null;
    return {
      ...p,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        phone: user.phone,
      },
      outlet: { businessId: outlet.businessId },
      workSchedule,
    };
  }

  private hydrateAttendance(a: MemStaffAttendance) {
    const staff = this.staffProfiles.find((s) => s.id === a.staffProfileId)!;
    const user = this.users.find((u) => u.id === staff.userId)!;
    const outlet = this.outlets.find((o) => o.id === a.outletId)!;
    const workSchedule = a.workScheduleId
      ? (this.workSchedules.find((w) => w.id === a.workScheduleId) ?? null)
      : null;
    return {
      ...a,
      workSchedule,
      outlet: { businessId: outlet.businessId },
      staffProfile: {
        id: staff.id,
        userId: staff.userId,
        employeeCode: staff.employeeCode,
        designation: staff.designation,
        user: { name: user.name },
      },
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
      workSchedule: {
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemWorkSchedule = {
            id: randomUUID(),
            outletId: String(data.outletId),
            name: String(data.name),
            shiftType: data.shiftType as ShiftType,
            startTime: String(data.startTime),
            endTime: String(data.endTime),
            breakDurationMinutes: (data.breakDurationMinutes as number) ?? 30,
            daysOfWeek: (data.daysOfWeek as DayOfWeek[]) ?? [],
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          this.workSchedules.push(row);
          return Promise.resolve(row);
        },
        findFirst: ({ where }: { where: { id?: string; outletId?: string; isActive?: boolean } }) =>
          Promise.resolve(
            this.workSchedules.find(
              (w) =>
                (!where.id || w.id === where.id) &&
                (!where.outletId || w.outletId === where.outletId) &&
                (where.isActive === undefined || w.isActive === where.isActive),
            ) ?? null,
          ),
        findMany: ({ where }: { where?: { outletId?: string; isActive?: boolean } } = {}) =>
          Promise.resolve(
            this.workSchedules.filter(
              (w) =>
                (!where?.outletId || w.outletId === where.outletId) &&
                (where?.isActive === undefined || w.isActive === where.isActive),
            ),
          ),
      },
      staffProfile: {
        findUnique: ({ where }: { where: { id?: string; userId?: string } }) => {
          const found = this.staffProfiles.find(
            (s) =>
              (where.id !== undefined && s.id === where.id) ||
              (where.userId !== undefined && s.userId === where.userId),
          );
          return Promise.resolve(found ? this.hydrateStaffProfile(found) : null);
        },
        findFirst: ({
          where,
        }: {
          where: { id?: string; outletId?: string; employeeCode?: string };
        }) => {
          const found = this.staffProfiles.find(
            (s) =>
              (!where.id || s.id === where.id) &&
              (!where.outletId || s.outletId === where.outletId) &&
              (!where.employeeCode || s.employeeCode === where.employeeCode),
          );
          return Promise.resolve(found ? this.hydrateStaffProfile(found) : null);
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemStaffProfile = {
            id: randomUUID(),
            userId: String(data.userId),
            outletId: String(data.outletId),
            workScheduleId: (data.workScheduleId as string | null) ?? null,
            employeeCode: String(data.employeeCode),
            designation: String(data.designation),
            department: (data.department as string | null) ?? null,
            employmentType: data.employmentType as EmploymentType,
            joiningDate: data.joiningDate as Date,
            relievingDate: null,
            emergencyContactName: (data.emergencyContactName as string | null) ?? null,
            emergencyContactPhone: (data.emergencyContactPhone as string | null) ?? null,
            bankAccountNumber: (data.bankAccountNumber as string | null) ?? null,
            ifscCode: (data.ifscCode as string | null) ?? null,
            panNumber: (data.panNumber as string | null) ?? null,
            aadhaarLast4: (data.aadhaarLast4 as string | null) ?? null,
            monthlySalary: (data.monthlySalary as Prisma.Decimal | null) ?? null,
            hourlyRate: (data.hourlyRate as Prisma.Decimal | null) ?? null,
            notes: (data.notes as string | null) ?? null,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          this.staffProfiles.push(row);
          return Promise.resolve(this.hydrateStaffProfile(row));
        },
        findMany: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.staffProfiles
              .filter((s) => !where?.outletId || s.outletId === where.outletId)
              .map((s) => this.hydrateStaffProfile(s)),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.staffProfiles.filter((s) => !where?.outletId || s.outletId === where.outletId)
              .length,
          ),
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.staffProfiles.find((s) => s.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateStaffProfile(row));
        },
      },
      staffAttendance: {
        findUnique: ({
          where,
        }: {
          where: {
            staffProfileId_attendanceDate?: { staffProfileId: string; attendanceDate: Date };
          };
        }) => {
          const key = where.staffProfileId_attendanceDate;
          if (!key) return Promise.resolve(null);
          const dateStr = key.attendanceDate.toISOString().slice(0, 10);
          const found = this.staffAttendances.find(
            (a) =>
              a.staffProfileId === key.staffProfileId &&
              a.attendanceDate.toISOString().slice(0, 10) === dateStr,
          );
          return Promise.resolve(found ? this.hydrateAttendance(found) : null);
        },
        findFirst: ({ where }: { where: { id?: string; outletId?: string } }) => {
          const found = this.staffAttendances.find(
            (a) =>
              (!where.id || a.id === where.id) &&
              (!where.outletId || a.outletId === where.outletId),
          );
          return Promise.resolve(found ? this.hydrateAttendance(found) : null);
        },
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemStaffAttendance = {
            id: randomUUID(),
            staffProfileId: String(data.staffProfileId),
            outletId: String(data.outletId),
            workScheduleId: (data.workScheduleId as string | null) ?? null,
            attendanceDate: data.attendanceDate as Date,
            status: (data.status as AttendanceStatus) ?? AttendanceStatus.PRESENT,
            checkInTime: (data.checkInTime as Date | null) ?? null,
            checkOutTime: (data.checkOutTime as Date | null) ?? null,
            breakMinutes: (data.breakMinutes as number) ?? 0,
            workMinutes: (data.workMinutes as number) ?? 0,
            overtimeMinutes: (data.overtimeMinutes as number) ?? 0,
            notes: (data.notes as string | null) ?? null,
            recordedById: (data.recordedById as string | null) ?? null,
            createdAt: now,
            updatedAt: now,
          };
          this.staffAttendances.push(row);
          return Promise.resolve(this.hydrateAttendance(row));
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.staffAttendances.find((a) => a.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(this.hydrateAttendance(row));
        },
        findMany: ({
          where,
        }: {
          where?: {
            outletId?: string;
            staffProfileId?: string;
            attendanceDate?: { gte?: Date; lte?: Date };
          };
        } = {}) =>
          Promise.resolve(
            this.staffAttendances
              .filter(
                (a) =>
                  (!where?.outletId || a.outletId === where.outletId) &&
                  (!where?.staffProfileId || a.staffProfileId === where.staffProfileId) &&
                  (!where?.attendanceDate?.gte || a.attendanceDate >= where.attendanceDate.gte) &&
                  (!where?.attendanceDate?.lte || a.attendanceDate <= where.attendanceDate.lte),
              )
              .map((a) => this.hydrateAttendance(a)),
          ),
        count: ({ where }: { where?: { outletId?: string } } = {}) =>
          Promise.resolve(
            this.staffAttendances.filter((a) => !where?.outletId || a.outletId === where.outletId)
              .length,
          ),
      },
      cashierShift: {
        findMany: ({
          where,
        }: {
          where?: { outletId?: string; openedAt?: { gte?: Date; lte?: Date } };
        } = {}) =>
          Promise.resolve(
            this.cashierShifts.filter(
              (cs) =>
                (!where?.outletId || cs.outletId === where.outletId) &&
                (!where?.openedAt?.gte || cs.openedAt >= where.openedAt.gte) &&
                (!where?.openedAt?.lte || cs.openedAt <= where.openedAt.lte),
            ),
          ),
      },
      leaveRequest: {
        findFirst: ({
          where,
        }: {
          where: {
            staffProfileId?: string;
            status?: LeaveStatus;
            id?: { not?: string };
            fromDate?: { lte?: Date };
            toDate?: { gte?: Date };
          };
        }) => {
          const found = this.leaveRequests.find((lr) => {
            if (where.staffProfileId && lr.staffProfileId !== where.staffProfileId) return false;
            if (where.status && lr.status !== where.status) return false;
            if (where.id?.not && lr.id === where.id.not) return false;
            if (where.fromDate?.lte && lr.fromDate > where.fromDate.lte) return false;
            if (where.toDate?.gte && lr.toDate < where.toDate.gte) return false;
            return true;
          });
          return Promise.resolve(found ?? null);
        },
        findUnique: ({ where }: { where: { id: string } }) => {
          const lr = this.leaveRequests.find((x) => x.id === where.id);
          if (!lr) return Promise.resolve(null);
          const outlet = this.outlets.find((o) => o.id === lr.outletId)!;
          return Promise.resolve({
            ...lr,
            outlet: { businessId: outlet.businessId },
          });
        },
        findMany: ({ where }: { where?: { staffProfileId?: string } } = {}) =>
          Promise.resolve(
            this.leaveRequests.filter(
              (lr) => !where?.staffProfileId || lr.staffProfileId === where.staffProfileId,
            ),
          ),
        create: ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: MemLeaveRequest = {
            id: randomUUID(),
            staffProfileId: String(data.staffProfileId),
            outletId: String(data.outletId),
            fromDate: data.fromDate as Date,
            toDate: data.toDate as Date,
            leaveType: String(data.leaveType),
            reason: String(data.reason),
            status: (data.status as LeaveStatus) ?? LeaveStatus.PENDING,
            approvedById: null,
            approvalNotes: null,
            createdAt: now,
            updatedAt: now,
          };
          this.leaveRequests.push(row);
          return Promise.resolve(row);
        },
        update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = this.leaveRequests.find((x) => x.id === where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return Promise.resolve(row);
        },
      },
    };

    return prismaObj as unknown as PrismaService;
  }
}

describe('Staff Management, Shifts & Attendance (Step 13 E2E)', () => {
  let app: INestApplication;
  let store: InMemoryStaffPrisma;
  let adminToken: string;
  let viewerToken: string;

  const businessId = randomUUID();
  const outletId = randomUUID();
  const adminId = randomUUID();
  const viewerId = randomUUID();
  const staffUserId = randomUUID();

  async function loginAs(username: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier: username, password: 'Password123!' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  beforeAll(async () => {
    store = new InMemoryStaffPrisma();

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

    const viewerRoleId = randomUUID();
    store.roles.push({
      id: viewerRoleId,
      code: 'STAFF_VIEWER',
      name: 'Staff Viewer',
      scope: RoleScope.OUTLET,
      hierarchyLevel: 50,
      isSystem: false,
      isActive: true,
    });
    const staffViewPermId = permIdByCode.get('staff.view')!;
    store.rolePermissions.push({ roleId: viewerRoleId, permissionId: staffViewPermId });

    store.businesses.push({
      id: businessId,
      name: 'Staff Test Biz',
      code: 'STF-BIZ',
      status: BusinessStatus.ACTIVE,
      isActive: true,
    });
    store.businessSettings.push({ businessId, defaultCurrency: 'INR', timezone: 'UTC' });

    store.outlets.push({
      id: outletId,
      businessId,
      name: 'Staff Outlet 1',
      code: 'STF-OUT-1',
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
        name: 'Staff Admin',
        email: 'stfadmin@test.com',
        username: 'stfadmin',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: viewerId,
        name: 'Staff Viewer User',
        email: 'stfviewer@test.com',
        username: 'stfviewer',
        phone: null,
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
      {
        id: staffUserId,
        name: 'Arjun Cashier',
        email: 'arjun@test.com',
        username: 'arjun_cashier',
        phone: '9876543210',
        passwordHash: pwdHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
        passwordChangedAt: null,
      },
    );
    store.businessUsers.push(
      { userId: adminId, businessId, isOwner: true, isActive: true },
      { userId: viewerId, businessId, isOwner: false, isActive: true },
      { userId: staffUserId, businessId, isOwner: false, isActive: true },
    );
    store.userOutletAccess.push(
      { userId: adminId, outletId, isActive: true },
      { userId: viewerId, outletId, isActive: true },
      { userId: staffUserId, outletId, isActive: true },
    );
    store.userRoles.push(
      {
        userId: adminId,
        roleId: roleIdByCode.get('ADMIN')!,
        businessId,
        outletId: null,
      },
      {
        userId: viewerId,
        roleId: viewerRoleId,
        businessId,
        outletId,
      },
    );

    store.cashierShifts.push({
      id: randomUUID(),
      outletId,
      cashierId: staffUserId,
      openedAt: new Date('2026-11-30T10:00:00.000Z'),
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
    adminToken = await loginAs('stfadmin', '10.93.0.1');
    viewerToken = await loginAs('stfviewer', '10.93.0.2');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('handles schedules, staff profile masking, attendance overtime/idempotency, leave overlap conflicts, and summary', async () => {
    // 1. Create work schedule (09:00 - 17:00, 30m break => 450 scheduled mins)
    const schedRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/staff/schedules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Morning Shift',
        shiftType: ShiftType.MORNING,
        startTime: '09:00',
        endTime: '17:00',
        breakDurationMinutes: 30,
        daysOfWeek: [DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY],
      })
      .expect(201);

    const scheduleId = (schedRes.body as { data: { id: string } }).data.id;

    // 2. Create staff profile with sensitive HR fields
    const createStaffRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/staff`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: staffUserId,
        workScheduleId: scheduleId,
        employeeCode: 'STF-101',
        designation: 'Senior Cashier',
        department: 'Billing',
        employmentType: EmploymentType.FULL_TIME,
        joiningDate: '2026-11-01',
        bankAccountNumber: '998877665544',
        ifscCode: 'HDFC0001122',
        panNumber: 'ABCDE1234F',
        aadhaarLast4: '8765',
        monthlySalary: '24000.00',
      })
      .expect(201);

    const staffData = (
      createStaffRes.body as {
        data: { id: string; bankAccountNumber?: string; monthlySalary: string };
      }
    ).data;
    expect(staffData.bankAccountNumber).toBe('998877665544');
    expect(staffData.monthlySalary).toBe('24000.00');
    const staffProfileId = staffData.id;

    // 3. Viewer without staff.manage cannot see sensitive HR fields; Admin can
    const maskedRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/staff/${staffProfileId}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);
    const maskedBody = (
      maskedRes.body as {
        data: {
          bankAccountNumber?: string;
          ifscCode?: string;
          panNumber?: string;
          aadhaarLast4?: string;
        };
      }
    ).data;
    expect(maskedBody.bankAccountNumber).toBeUndefined();
    expect(maskedBody.ifscCode).toBeUndefined();
    expect(maskedBody.panNumber).toBeUndefined();
    expect(maskedBody.aadhaarLast4).toBeUndefined();

    const fullRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/staff/${staffProfileId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((fullRes.body as { data: { panNumber?: string } }).data.panNumber).toBe('ABCDE1234F');

    // 4. Record check-in
    const checkInRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/attendance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        staffProfileId,
        attendanceDate: '2026-11-30',
        status: AttendanceStatus.PRESENT,
        checkInTime: '2026-11-30T09:00:00.000Z',
      })
      .expect(201);

    const checkInPayload = (
      checkInRes.body as {
        data: { duplicate: boolean; record: { id: string } };
      }
    ).data;
    expect(checkInPayload.duplicate).toBe(false);
    const attendanceId = checkInPayload.record.id;

    // 5. Duplicate attendance returns existing record without creating a second one
    const dupRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/outlets/${outletId}/attendance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        staffProfileId,
        attendanceDate: '2026-11-30',
        checkInTime: '2026-11-30T09:05:00.000Z',
      })
      .expect(201);

    const dupPayload = (dupRes.body as { data: { duplicate: boolean; record: { id: string } } })
      .data;
    expect(dupPayload.duplicate).toBe(true);
    expect(dupPayload.record.id).toBe(attendanceId);

    // 6. Update check-out (09:00 -> 19:00 = 600 gross - 30 break = 570 workMinutes, 570 - 450 = 120 overtimeMinutes)
    const checkoutRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/outlets/${outletId}/attendance/${attendanceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        checkOutTime: '2026-11-30T19:00:00.000Z',
        breakMinutes: 30,
      })
      .expect(200);

    const checkoutData = (
      checkoutRes.body as {
        data: { workMinutes: number; overtimeMinutes: number };
      }
    ).data;
    expect(checkoutData.workMinutes).toBe(570);
    expect(checkoutData.overtimeMinutes).toBe(120);

    // 7. Request leave -> Approve -> Overlapping leave returns 409
    const leaveRes = await request(app.getHttpServer() as App)
      .post(`/api/v1/staff/${staffProfileId}/leaves`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromDate: '2026-12-05',
        toDate: '2026-12-07',
        leaveType: 'CASUAL',
        reason: 'Out of town',
      })
      .expect(201);

    const leaveId = (leaveRes.body as { data: { id: string } }).data.id;

    const approveRes = await request(app.getHttpServer() as App)
      .patch(`/api/v1/leaves/${leaveId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalNotes: 'Approved by manager' })
      .expect(200);

    expect((approveRes.body as { data: { status: LeaveStatus } }).data.status).toBe(
      LeaveStatus.APPROVED,
    );

    await request(app.getHttpServer() as App)
      .post(`/api/v1/staff/${staffProfileId}/leaves`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromDate: '2026-12-06',
        toDate: '2026-12-08',
        leaveType: 'SICK',
        reason: 'Overlapping date test',
      })
      .expect(409);

    // 8. Verify attendance summary with CashierShift cross-reference
    const summaryRes = await request(app.getHttpServer() as App)
      .get(`/api/v1/outlets/${outletId}/attendance/summary`)
      .query({ from: '2026-11-30', to: '2026-11-30' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const summaryData = (
      summaryRes.body as {
        data: {
          totalRecords: number;
          totalWorkMinutes: number;
          totalOvertimeMinutes: number;
          staffBreakdown: Array<{ staffProfileId: string; cashierShiftsCount: number }>;
        };
      }
    ).data;
    expect(summaryData.totalRecords).toBe(1);
    expect(summaryData.totalWorkMinutes).toBe(570);
    expect(summaryData.totalOvertimeMinutes).toBe(120);
    expect(summaryData.staffBreakdown[0]?.cashierShiftsCount).toBe(1);
  });
});
