import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { LeaveStatus } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { CreateLeaveRequestDto, ReviewLeaveRequestDto } from '../dto/leave.dto.js';
import type { LeaveRequestView } from '../interfaces/staff.interface.js';

function toLeaveView(record: {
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
}): LeaveRequestView {
  return {
    ...record,
    fromDate: record.fromDate.toISOString().slice(0, 10),
    toDate: record.toDate.toISOString().slice(0, 10),
  };
}

@Injectable()
export class LeavesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  private async assertNoApprovedLeaveOverlap(
    staffProfileId: string,
    fromDate: Date,
    toDate: Date,
    excludeLeaveId?: string,
  ): Promise<void> {
    const overlapping = await this.prisma.leaveRequest.findFirst({
      where: {
        staffProfileId,
        status: LeaveStatus.APPROVED,
        ...(excludeLeaveId ? { id: { not: excludeLeaveId } } : {}),
        fromDate: { lte: toDate },
        toDate: { gte: fromDate },
      },
      select: { id: true, fromDate: true, toDate: true },
    });

    if (overlapping) {
      throw new ConflictException(
        `Leave request overlaps with existing approved leave (${overlapping.fromDate.toISOString().slice(0, 10)} to ${overlapping.toDate.toISOString().slice(0, 10)})`,
      );
    }
  }

  async create(
    staffProfileId: string,
    dto: CreateLeaveRequestDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<LeaveRequestView> {
    const staff = await this.prisma.staffProfile.findUnique({
      where: { id: staffProfileId },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!staff) {
      throw new NotFoundException(`StaffProfile ${staffProfileId} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, staff.outletId);

    const fromDate = new Date(`${dto.fromDate.slice(0, 10)}T00:00:00.000Z`);
    const toDate = new Date(`${dto.toDate.slice(0, 10)}T00:00:00.000Z`);
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must be earlier than or equal to toDate');
    }

    await this.assertNoApprovedLeaveOverlap(staffProfileId, fromDate, toDate);

    const created = await this.prisma.leaveRequest.create({
      data: {
        staffProfileId,
        outletId: staff.outletId,
        fromDate,
        toDate,
        leaveType: dto.leaveType,
        reason: dto.reason,
        status: LeaveStatus.PENDING,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: staff.outlet.businessId,
      outletId: staff.outletId,
      action: 'leave.requested',
      targetType: 'LEAVE_REQUEST',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        staffProfileId,
        fromDate: dto.fromDate.slice(0, 10),
        toDate: dto.toDate.slice(0, 10),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toLeaveView(created);
  }

  async findForStaff(
    staffProfileId: string,
    actor: AuthenticatedUser,
  ): Promise<LeaveRequestView[]> {
    const staff = await this.prisma.staffProfile.findUnique({
      where: { id: staffProfileId },
      select: { id: true, outletId: true },
    });
    if (!staff) {
      throw new NotFoundException(`StaffProfile ${staffProfileId} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, staff.outletId);

    const rows = await this.prisma.leaveRequest.findMany({
      where: { staffProfileId },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => toLeaveView(row));
  }

  async approve(
    id: string,
    dto: ReviewLeaveRequestDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<LeaveRequestView> {
    const leave = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!leave) {
      throw new NotFoundException(`LeaveRequest ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, leave.outletId);

    if (leave.status !== LeaveStatus.PENDING) {
      throw new ConflictException(
        `Only PENDING leave requests can be approved (current: ${leave.status})`,
      );
    }

    await this.assertNoApprovedLeaveOverlap(
      leave.staffProfileId,
      leave.fromDate,
      leave.toDate,
      leave.id,
    );

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.APPROVED,
        approvedById: actor.id,
        approvalNotes: dto.approvalNotes ?? null,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: leave.outlet.businessId,
      outletId: leave.outletId,
      action: 'leave.approved',
      targetType: 'LEAVE_REQUEST',
      targetId: id,
      status: 'SUCCESS',
      metadata: { staffProfileId: leave.staffProfileId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toLeaveView(updated);
  }

  async reject(
    id: string,
    dto: ReviewLeaveRequestDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<LeaveRequestView> {
    const leave = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!leave) {
      throw new NotFoundException(`LeaveRequest ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, leave.outletId);

    if (leave.status !== LeaveStatus.PENDING) {
      throw new ConflictException(
        `Only PENDING leave requests can be rejected (current: ${leave.status})`,
      );
    }

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.REJECTED,
        approvedById: actor.id,
        approvalNotes: dto.approvalNotes ?? null,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: leave.outlet.businessId,
      outletId: leave.outletId,
      action: 'leave.rejected',
      targetType: 'LEAVE_REQUEST',
      targetId: id,
      status: 'SUCCESS',
      metadata: { staffProfileId: leave.staffProfileId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toLeaveView(updated);
  }
}
