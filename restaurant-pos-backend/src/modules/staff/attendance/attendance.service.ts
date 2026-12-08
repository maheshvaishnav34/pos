import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { AttendanceStatus, type Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  AttendanceSummaryQueryDto,
  ListAttendanceQueryDto,
  RecordAttendanceDto,
  UpdateAttendanceDto,
} from '../dto/attendance.dto.js';
import type { StaffAttendanceView } from '../interfaces/staff.interface.js';

const DEFAULT_SCHEDULED_MINUTES = 480;

function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((part) => Number.parseInt(part, 10));
  return h * 60 + m;
}

export function computeScheduledMinutes(
  schedule: { startTime: string; endTime: string; breakDurationMinutes: number } | null | undefined,
): number {
  if (!schedule) {
    return DEFAULT_SCHEDULED_MINUTES;
  }
  const start = parseHhMmToMinutes(schedule.startTime);
  let end = parseHhMmToMinutes(schedule.endTime);
  if (end <= start) {
    end += 24 * 60;
  }
  return Math.max(0, end - start - schedule.breakDurationMinutes);
}

export function calculateWorkAndOvertimeMinutes(params: {
  checkInTime: Date | null;
  checkOutTime: Date | null;
  breakMinutes: number;
  scheduledMinutes: number;
}): { workMinutes: number; overtimeMinutes: number } {
  if (!params.checkInTime || !params.checkOutTime) {
    return { workMinutes: 0, overtimeMinutes: 0 };
  }
  const diffMs = params.checkOutTime.getTime() - params.checkInTime.getTime();
  if (diffMs < 0) {
    throw new BadRequestException('checkOutTime must be greater than or equal to checkInTime');
  }
  const grossMinutes = Math.floor(diffMs / 60_000);
  const workMinutes = Math.max(0, grossMinutes - params.breakMinutes);
  const overtimeMinutes = Math.max(0, workMinutes - params.scheduledMinutes);
  return { workMinutes, overtimeMinutes };
}

function toAttendanceView(record: {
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
}): StaffAttendanceView {
  return {
    ...record,
    attendanceDate: record.attendanceDate.toISOString().slice(0, 10),
  };
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async record(
    outletId: string,
    dto: RecordAttendanceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const staff = await this.prisma.staffProfile.findFirst({
      where: { id: dto.staffProfileId, outletId },
      include: {
        workSchedule: true,
        outlet: { select: { businessId: true } },
      },
    });
    if (!staff) {
      throw new NotFoundException(`StaffProfile ${dto.staffProfileId} not found in outlet`);
    }

    const attendanceDate = new Date(`${dto.attendanceDate.slice(0, 10)}T00:00:00.000Z`);

    // Duplicate attendance guard: return existing record if one already exists for (staffProfileId, attendanceDate)
    const existing = await this.prisma.staffAttendance.findUnique({
      where: {
        staffProfileId_attendanceDate: {
          staffProfileId: dto.staffProfileId,
          attendanceDate,
        },
      },
    });
    if (existing) {
      return {
        duplicate: true,
        record: toAttendanceView(existing),
      };
    }

    let resolvedSchedule = staff.workSchedule;
    if (dto.workScheduleId) {
      const explicitSchedule = await this.prisma.workSchedule.findFirst({
        where: { id: dto.workScheduleId, outletId },
      });
      if (!explicitSchedule) {
        throw new NotFoundException(`WorkSchedule ${dto.workScheduleId} not found in outlet`);
      }
      resolvedSchedule = explicitSchedule;
    }

    const checkInTime = dto.checkInTime ? new Date(dto.checkInTime) : null;
    const checkOutTime = dto.checkOutTime ? new Date(dto.checkOutTime) : null;
    const breakMinutes = dto.breakMinutes ?? 0;
    const scheduledMinutes = computeScheduledMinutes(resolvedSchedule);

    const { workMinutes, overtimeMinutes } = calculateWorkAndOvertimeMinutes({
      checkInTime,
      checkOutTime,
      breakMinutes,
      scheduledMinutes,
    });

    const created = await this.prisma.staffAttendance.create({
      data: {
        staffProfileId: dto.staffProfileId,
        outletId,
        workScheduleId: resolvedSchedule?.id ?? null,
        attendanceDate,
        status: dto.status ?? AttendanceStatus.PRESENT,
        checkInTime,
        checkOutTime,
        breakMinutes,
        workMinutes,
        overtimeMinutes,
        notes: dto.notes ?? null,
        recordedById: actor.id,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: staff.outlet.businessId,
      outletId,
      action: 'staff.attendance.recorded',
      targetType: 'STAFF_ATTENDANCE',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        staffProfileId: dto.staffProfileId,
        attendanceDate: dto.attendanceDate.slice(0, 10),
        status: created.status,
        workMinutes,
        overtimeMinutes,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      duplicate: false,
      record: toAttendanceView(created),
    };
  }

  async findAll(outletId: string, query: ListAttendanceQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.StaffAttendanceWhereInput = { outletId };
    if (query.staffProfileId) where.staffProfileId = query.staffProfileId;
    if (query.status) where.status = query.status;
    if (query.from || query.to) {
      where.attendanceDate = {
        ...(query.from ? { gte: new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }

    const [rows, total] = await Promise.all([
      this.prisma.staffAttendance.findMany({
        where,
        include: {
          staffProfile: {
            select: {
              id: true,
              employeeCode: true,
              designation: true,
              user: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { attendanceDate: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.staffAttendance.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        ...toAttendanceView(row),
        staffProfile: row.staffProfile,
      })),
      total,
      page,
      limit,
    };
  }

  async update(
    outletId: string,
    id: string,
    dto: UpdateAttendanceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const existing = await this.prisma.staffAttendance.findFirst({
      where: { id, outletId },
      include: {
        workSchedule: true,
        outlet: { select: { businessId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`StaffAttendance ${id} not found in outlet`);
    }

    const checkInTime =
      dto.checkInTime !== undefined ? new Date(dto.checkInTime) : existing.checkInTime;
    const checkOutTime =
      dto.checkOutTime !== undefined ? new Date(dto.checkOutTime) : existing.checkOutTime;
    const breakMinutes = dto.breakMinutes ?? existing.breakMinutes;
    const scheduledMinutes = computeScheduledMinutes(existing.workSchedule);

    const { workMinutes, overtimeMinutes } = calculateWorkAndOvertimeMinutes({
      checkInTime,
      checkOutTime,
      breakMinutes,
      scheduledMinutes,
    });

    const updated = await this.prisma.staffAttendance.update({
      where: { id },
      data: {
        ...(dto.status !== undefined && { status: dto.status }),
        checkInTime,
        checkOutTime,
        breakMinutes,
        workMinutes,
        overtimeMinutes,
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId,
      action: 'staff.attendance.updated',
      targetType: 'STAFF_ATTENDANCE',
      targetId: id,
      status: 'SUCCESS',
      metadata: { workMinutes, overtimeMinutes },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toAttendanceView(updated);
  }

  async getSummary(outletId: string, query: AttendanceSummaryQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const from = new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`);
    const to = new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`);
    if (from > to) {
      throw new BadRequestException('from date must be earlier than or equal to to date');
    }

    const [attendances, cashierShifts] = await Promise.all([
      this.prisma.staffAttendance.findMany({
        where: {
          outletId,
          attendanceDate: { gte: from, lte: to },
        },
        include: {
          staffProfile: {
            select: {
              id: true,
              userId: true,
              employeeCode: true,
              designation: true,
              user: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.cashierShift.findMany({
        where: {
          outletId,
          openedAt: { gte: from, lte: to },
        },
        select: { cashierId: true },
      }),
    ]);

    const shiftCountsByUserId = new Map<string, number>();
    for (const shift of cashierShifts) {
      shiftCountsByUserId.set(shift.cashierId, (shiftCountsByUserId.get(shift.cashierId) ?? 0) + 1);
    }

    const statusCounts: Record<string, number> = {
      PRESENT: 0,
      ABSENT: 0,
      LATE: 0,
      HALF_DAY: 0,
      HOLIDAY: 0,
      LEAVE: 0,
    };

    let totalWorkMinutes = 0;
    let totalOvertimeMinutes = 0;
    const byStaff = new Map<
      string,
      {
        staffProfileId: string;
        employeeCode: string;
        name: string;
        designation: string;
        daysRecorded: number;
        workMinutes: number;
        overtimeMinutes: number;
        cashierShiftsCount: number;
      }
    >();

    for (const att of attendances) {
      statusCounts[att.status] = (statusCounts[att.status] ?? 0) + 1;
      totalWorkMinutes += att.workMinutes;
      totalOvertimeMinutes += att.overtimeMinutes;

      const entry = byStaff.get(att.staffProfileId) ?? {
        staffProfileId: att.staffProfileId,
        employeeCode: att.staffProfile.employeeCode,
        name: att.staffProfile.user.name,
        designation: att.staffProfile.designation,
        daysRecorded: 0,
        workMinutes: 0,
        overtimeMinutes: 0,
        cashierShiftsCount: shiftCountsByUserId.get(att.staffProfile.userId) ?? 0,
      };
      entry.daysRecorded += 1;
      entry.workMinutes += att.workMinutes;
      entry.overtimeMinutes += att.overtimeMinutes;
      byStaff.set(att.staffProfileId, entry);
    }

    return {
      outletId,
      from: query.from.slice(0, 10),
      to: query.to.slice(0, 10),
      totalRecords: attendances.length,
      totalWorkMinutes,
      totalOvertimeMinutes,
      byStatus: statusCounts,
      staffBreakdown: Array.from(byStaff.values()),
    };
  }
}
