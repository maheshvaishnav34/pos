import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { EmploymentType, Prisma, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { StaffService } from '../staff/staff.service.js';

function makeActor(permissions: string[]): AuthenticatedUser {
  return {
    id: 'actor-1',
    name: 'Manager',
    email: 'manager@example.com',
    username: 'manager',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 200,
    businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
    outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
    roles: [],
    permissions,
  };
}

describe('StaffService', () => {
  let service: StaffService;
  let prisma: {
    outlet: { findUnique: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    workSchedule: { findFirst: ReturnType<typeof vi.fn> };
    staffProfile: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let tenantAuth: { assertCanAccessOutlet: ReturnType<typeof vi.fn> };
  let auditService: { log: ReturnType<typeof vi.fn> };

  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

  beforeEach(() => {
    prisma = {
      outlet: { findUnique: vi.fn() },
      user: { findUnique: vi.fn() },
      workSchedule: { findFirst: vi.fn() },
      staffProfile: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
      },
    };
    tenantAuth = { assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined) };
    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new StaffService(
      prisma as unknown as PrismaService,
      tenantAuth as unknown as TenantAuthorizationService,
      auditService as unknown as AuditService,
    );
  });

  it('creates a staff profile, formats Decimal salary fields, and logs audit', async () => {
    prisma.outlet.findUnique.mockResolvedValue({ id: 'outlet-1', businessId: 'biz-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      name: 'Ramesh',
      email: 'ramesh@example.com',
      username: 'ramesh',
      phone: '9999999999',
    });
    prisma.staffProfile.findUnique.mockResolvedValue(null);
    prisma.staffProfile.findFirst.mockResolvedValue(null);

    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.staffProfile.create.mockResolvedValue({
      id: 'staff-1',
      userId: 'user-2',
      outletId: 'outlet-1',
      workScheduleId: null,
      employeeCode: 'EMP001',
      designation: 'Senior Captain',
      department: 'Service',
      employmentType: EmploymentType.FULL_TIME,
      joiningDate: now,
      relievingDate: null,
      emergencyContactName: 'Suresh',
      emergencyContactPhone: '8888888888',
      bankAccountNumber: '1234567890',
      ifscCode: 'SBIN0001234',
      panNumber: 'ABCDE1234F',
      aadhaarLast4: '4321',
      monthlySalary: new Prisma.Decimal('25000.00'),
      hourlyRate: null,
      notes: null,
      isActive: true,
      user: {
        id: 'user-2',
        name: 'Ramesh',
        email: 'ramesh@example.com',
        username: 'ramesh',
        phone: '9999999999',
      },
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.create(
      'outlet-1',
      {
        userId: 'user-2',
        employeeCode: 'EMP001',
        designation: 'Senior Captain',
        department: 'Service',
        employmentType: EmploymentType.FULL_TIME,
        joiningDate: '2026-11-30',
        bankAccountNumber: '1234567890',
        ifscCode: 'SBIN0001234',
        panNumber: 'ABCDE1234F',
        aadhaarLast4: '4321',
        monthlySalary: '25000.00',
      },
      makeActor(['staff.manage', 'staff.view']),
      meta,
    );

    expect(result.employeeCode).toBe('EMP001');
    expect(result.monthlySalary).toBe('25000.00');
    expect(result.bankAccountNumber).toBe('1234567890');
    expect(result.panNumber).toBe('ABCDE1234F');
    expect(auditService.log).toHaveBeenCalledTimes(1);
    const auditPayload = auditService.log.mock.calls[0][0] as { action: string; targetId: string };
    expect(auditPayload.action).toBe('staff.profile.created');
    expect(auditPayload.targetId).toBe('staff-1');
  });

  it('throws ConflictException when userId already has a staff profile', async () => {
    prisma.outlet.findUnique.mockResolvedValue({ id: 'outlet-1', businessId: 'biz-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      name: 'Ramesh',
      email: 'ramesh@example.com',
      username: 'ramesh',
      phone: null,
    });
    prisma.staffProfile.findUnique.mockResolvedValue({ id: 'existing-staff' });

    await expect(
      service.create(
        'outlet-1',
        {
          userId: 'user-2',
          employeeCode: 'EMP001',
          designation: 'Waiter',
          employmentType: EmploymentType.FULL_TIME,
          joiningDate: '2026-11-30',
        },
        makeActor(['staff.manage']),
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('throws ConflictException when employeeCode already exists in outlet', async () => {
    prisma.outlet.findUnique.mockResolvedValue({ id: 'outlet-1', businessId: 'biz-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      name: 'Ramesh',
      email: 'ramesh@example.com',
      username: 'ramesh',
      phone: null,
    });
    prisma.staffProfile.findUnique.mockResolvedValue(null);
    prisma.staffProfile.findFirst.mockResolvedValue({ id: 'other-staff' });

    await expect(
      service.create(
        'outlet-1',
        {
          userId: 'user-2',
          employeeCode: 'EMP001',
          designation: 'Waiter',
          employmentType: EmploymentType.FULL_TIME,
          joiningDate: '2026-11-30',
        },
        makeActor(['staff.manage']),
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('masks sensitive HR fields when caller lacks staff.manage permission', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.staffProfile.findUnique.mockResolvedValue({
      id: 'staff-1',
      userId: 'user-2',
      outletId: 'outlet-1',
      workScheduleId: null,
      employeeCode: 'EMP001',
      designation: 'Cook',
      department: 'Kitchen',
      employmentType: EmploymentType.FULL_TIME,
      joiningDate: now,
      relievingDate: null,
      emergencyContactName: 'Suresh',
      emergencyContactPhone: '8888888888',
      bankAccountNumber: '1234567890',
      ifscCode: 'SBIN0001234',
      panNumber: 'ABCDE1234F',
      aadhaarLast4: '4321',
      monthlySalary: new Prisma.Decimal('18000.00'),
      hourlyRate: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const viewOnlyResult = await service.findOne('staff-1', makeActor(['staff.view']));
    expect(viewOnlyResult.bankAccountNumber).toBeUndefined();
    expect(viewOnlyResult.ifscCode).toBeUndefined();
    expect(viewOnlyResult.panNumber).toBeUndefined();
    expect(viewOnlyResult.aadhaarLast4).toBeUndefined();
    expect(viewOnlyResult.monthlySalary).toBe('18000.00');

    const manageResult = await service.findOne(
      'staff-1',
      makeActor(['staff.view', 'staff.manage']),
    );
    expect(manageResult.bankAccountNumber).toBe('1234567890');
    expect(manageResult.ifscCode).toBe('SBIN0001234');
    expect(manageResult.panNumber).toBe('ABCDE1234F');
    expect(manageResult.aadhaarLast4).toBe('4321');
  });

  it('throws NotFoundException when staff profile is missing', async () => {
    prisma.staffProfile.findUnique.mockResolvedValue(null);
    await expect(service.findOne('missing-id', makeActor(['staff.view']))).rejects.toThrow(
      NotFoundException,
    );
  });
});
