import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { AttendanceStatus, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import {
  AttendanceService,
  calculateWorkAndOvertimeMinutes,
  computeScheduledMinutes,
} from '../attendance/attendance.service.js';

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
  permissions: ['staff.attendance', 'staff.view'],
};

const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

describe('AttendanceService', () => {
  let service: AttendanceService;
  let prisma: {
    staffProfile: { findFirst: ReturnType<typeof vi.fn> };
    workSchedule: { findFirst: ReturnType<typeof vi.fn> };
    staffAttendance: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    cashierShift: { findMany: ReturnType<typeof vi.fn> };
  };
  let tenantAuth: { assertCanAccessOutlet: ReturnType<typeof vi.fn> };
  let auditService: { log: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = {
      staffProfile: { findFirst: vi.fn() },
      workSchedule: { findFirst: vi.fn() },
      staffAttendance: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      cashierShift: { findMany: vi.fn() },
    };
    tenantAuth = { assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined) };
    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new AttendanceService(
      prisma as unknown as PrismaService,
      tenantAuth as unknown as TenantAuthorizationService,
      auditService as unknown as AuditService,
    );
  });

  it('computes scheduled, work, and overtime minutes accurately including overnight shifts', () => {
    const dayShift = computeScheduledMinutes({
      startTime: '09:00',
      endTime: '18:00',
      breakDurationMinutes: 60,
    });
    expect(dayShift).toBe(480);

    const nightShift = computeScheduledMinutes({
      startTime: '22:00',
      endTime: '06:00',
      breakDurationMinutes: 30,
    });
    expect(nightShift).toBe(450);

    const calc = calculateWorkAndOvertimeMinutes({
      checkInTime: new Date('2026-11-30T09:00:00.000Z'),
      checkOutTime: new Date('2026-11-30T19:30:00.000Z'),
      breakMinutes: 60,
      scheduledMinutes: 480,
    });
    expect(calc.workMinutes).toBe(570);
    expect(calc.overtimeMinutes).toBe(90);
  });

  it('returns existing attendance with duplicate=true when (staffProfileId, attendanceDate) exists', async () => {
    const date = new Date('2026-11-30T00:00:00.000Z');
    prisma.staffProfile.findFirst.mockResolvedValue({
      id: 'staff-1',
      outletId: 'outlet-1',
      workSchedule: null,
      outlet: { businessId: 'biz-1' },
    });
    prisma.staffAttendance.findUnique.mockResolvedValue({
      id: 'att-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      workScheduleId: null,
      attendanceDate: date,
      status: AttendanceStatus.PRESENT,
      checkInTime: new Date('2026-11-30T09:00:00.000Z'),
      checkOutTime: null,
      breakMinutes: 0,
      workMinutes: 0,
      overtimeMinutes: 0,
      notes: null,
      recordedById: 'actor-1',
      createdAt: date,
      updatedAt: date,
    });

    const result = await service.record(
      'outlet-1',
      {
        staffProfileId: 'staff-1',
        attendanceDate: '2026-11-30',
        checkInTime: '2026-11-30T09:00:00.000Z',
      },
      actor,
      meta,
    );

    expect(result.duplicate).toBe(true);
    expect(result.record.id).toBe('att-1');
    expect(prisma.staffAttendance.create).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it('recalculates workMinutes and overtimeMinutes on check-out update', async () => {
    const date = new Date('2026-11-30T00:00:00.000Z');
    const checkIn = new Date('2026-11-30T09:00:00.000Z');
    const checkOut = new Date('2026-11-30T19:00:00.000Z');
    prisma.staffAttendance.findFirst.mockResolvedValue({
      id: 'att-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      workScheduleId: 'sched-1',
      attendanceDate: date,
      status: AttendanceStatus.PRESENT,
      checkInTime: checkIn,
      checkOutTime: null,
      breakMinutes: 0,
      workMinutes: 0,
      overtimeMinutes: 0,
      notes: null,
      recordedById: 'actor-1',
      createdAt: date,
      updatedAt: date,
      workSchedule: { startTime: '09:00', endTime: '17:00', breakDurationMinutes: 30 },
      outlet: { businessId: 'biz-1' },
    });
    prisma.staffAttendance.update.mockResolvedValue({
      id: 'att-1',
      staffProfileId: 'staff-1',
      outletId: 'outlet-1',
      workScheduleId: 'sched-1',
      attendanceDate: date,
      status: AttendanceStatus.PRESENT,
      checkInTime: checkIn,
      checkOutTime: checkOut,
      breakMinutes: 30,
      workMinutes: 570,
      overtimeMinutes: 120,
      notes: null,
      recordedById: 'actor-1',
      createdAt: date,
      updatedAt: date,
    });

    const updated = await service.update(
      'outlet-1',
      'att-1',
      {
        checkOutTime: '2026-11-30T19:00:00.000Z',
        breakMinutes: 30,
      },
      actor,
      meta,
    );

    const updateArgs = prisma.staffAttendance.update.mock.calls[0][0] as {
      data: { workMinutes: number; overtimeMinutes: number };
    };
    expect(updateArgs.data.workMinutes).toBe(570);
    expect(updateArgs.data.overtimeMinutes).toBe(120);
    expect(updated.workMinutes).toBe(570);
    expect(updated.overtimeMinutes).toBe(120);
  });

  it('rejects checkOutTime earlier than checkInTime', () => {
    expect(() =>
      calculateWorkAndOvertimeMinutes({
        checkInTime: new Date('2026-11-30T10:00:00.000Z'),
        checkOutTime: new Date('2026-11-30T09:00:00.000Z'),
        breakMinutes: 0,
        scheduledMinutes: 480,
      }),
    ).toThrow(BadRequestException);
  });
});
