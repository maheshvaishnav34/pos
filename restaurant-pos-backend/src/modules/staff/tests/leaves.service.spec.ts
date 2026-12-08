import { BadRequestException, ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { LeaveStatus, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { LeavesService } from '../leaves/leaves.service.js';

const actor: AuthenticatedUser = {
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
  permissions: ['staff.attendance', 'staff.leaves.manage', 'staff.view'],
};

const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

describe('LeavesService', () => {
  let service: LeavesService;
  let prisma: {
    staffProfile: { findUnique: ReturnType<typeof vi.fn> };
    leaveRequest: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let tenantAuth: { assertCanAccessOutlet: ReturnType<typeof vi.fn> };
  let auditService: { log: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = {
      staffProfile: { findUnique: vi.fn() },
      leaveRequest: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
    };
    tenantAuth = { assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined) };
    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new LeavesService(
      prisma as unknown as PrismaService,
      tenantAuth as unknown as TenantAuthorizationService,
      auditService as unknown as AuditService,
    );
  });

  it('rejects leave creation when fromDate > toDate', async () => {
    prisma.staffProfile.findUnique.mockResolvedValue({
      id: 'staff-1',
      outletId: 'outlet-1',
      outlet: { businessId: 'biz-1' },
    });

    await expect(
      service.create(
        'staff-1',
        {
          fromDate: '2026-12-05',
          toDate: '2026-12-03',
          leaveType: 'SICK',
          reason: 'Fever',
        },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects leave creation when overlapping an existing APPROVED leave', async () => {
    prisma.staffProfile.findUnique.mockResolvedValue({
      id: 'staff-1',
      outletId: 'outlet-1',
      outlet: { businessId: 'biz-1' },
    });
    prisma.leaveRequest.findFirst.mockResolvedValue({
      id: 'leave-existing',
      fromDate: new Date('2026-12-02T00:00:00.000Z'),
      toDate: new Date('2026-12-04T00:00:00.000Z'),
    });

    await expect(
      service.create(
        'staff-1',
        {
          fromDate: '2026-12-03',
          toDate: '2026-12-06',
          leaveType: 'CASUAL',
          reason: 'Family event',
        },
        actor,
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('approves a PENDING leave request and logs leave.approved audit', async () => {
    const fromDate = new Date('2026-12-10T00:00:00.000Z');
    const toDate = new Date('2026-12-11T00:00:00.000Z');
    prisma.leaveRequest.findUnique.mockResolvedValue({
      id: 'leave-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      fromDate,
      toDate,
      leaveType: 'CASUAL',
      reason: 'Personal work',
      status: LeaveStatus.PENDING,
      approvedById: null,
      approvalNotes: null,
      createdAt: fromDate,
      updatedAt: fromDate,
      outlet: { businessId: 'biz-1' },
    });
    prisma.leaveRequest.findFirst.mockResolvedValue(null);
    prisma.leaveRequest.update.mockResolvedValue({
      id: 'leave-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      fromDate,
      toDate,
      leaveType: 'CASUAL',
      reason: 'Personal work',
      status: LeaveStatus.APPROVED,
      approvedById: 'actor-1',
      approvalNotes: 'Approved',
      createdAt: fromDate,
      updatedAt: fromDate,
    });

    const result = await service.approve('leave-1', { approvalNotes: 'Approved' }, actor, meta);
    expect(result.status).toBe(LeaveStatus.APPROVED);
    expect(result.fromDate).toBe('2026-12-10');
    const auditPayload = auditService.log.mock.calls[0][0] as { action: string };
    expect(auditPayload.action).toBe('leave.approved');
  });

  it('rejects approving a non-PENDING leave request', async () => {
    const fromDate = new Date('2026-12-10T00:00:00.000Z');
    prisma.leaveRequest.findUnique.mockResolvedValue({
      id: 'leave-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      fromDate,
      toDate: fromDate,
      leaveType: 'CASUAL',
      reason: 'Personal work',
      status: LeaveStatus.REJECTED,
      outlet: { businessId: 'biz-1' },
    });

    await expect(
      service.approve('leave-1', { approvalNotes: 'Try again' }, actor, meta),
    ).rejects.toThrow(ConflictException);
  });
});
