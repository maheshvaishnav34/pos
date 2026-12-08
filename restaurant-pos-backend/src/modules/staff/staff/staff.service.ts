import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { type EmploymentType, Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateStaffProfileDto,
  ListStaffQueryDto,
  UpdateStaffProfileDto,
} from '../dto/staff.dto.js';
import type { StaffProfileView } from '../interfaces/staff.interface.js';

function canViewSensitiveHrFields(actor: AuthenticatedUser): boolean {
  return actor.isSuperAdmin || actor.permissions.includes('staff.manage');
}

export function toStaffProfileView(
  profile: {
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
    user?: {
      id: string;
      name: string;
      email: string;
      username: string;
      phone: string | null;
    };
  },
  actor: AuthenticatedUser,
): StaffProfileView {
  const includeSensitive = canViewSensitiveHrFields(actor);

  return {
    id: profile.id,
    userId: profile.userId,
    outletId: profile.outletId,
    workScheduleId: profile.workScheduleId,
    employeeCode: profile.employeeCode,
    designation: profile.designation,
    department: profile.department,
    employmentType: profile.employmentType,
    joiningDate: profile.joiningDate,
    relievingDate: profile.relievingDate,
    emergencyContactName: profile.emergencyContactName,
    emergencyContactPhone: profile.emergencyContactPhone,
    ...(includeSensitive
      ? {
          bankAccountNumber: profile.bankAccountNumber,
          ifscCode: profile.ifscCode,
          panNumber: profile.panNumber,
          aadhaarLast4: profile.aadhaarLast4,
        }
      : {}),
    monthlySalary: profile.monthlySalary ? formatDecimalMoney(profile.monthlySalary) : null,
    hourlyRate: profile.hourlyRate ? formatDecimalMoney(profile.hourlyRate) : null,
    notes: profile.notes,
    isActive: profile.isActive,
    ...(profile.user ? { user: profile.user } : {}),
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    outletId: string,
    dto: CreateStaffProfileDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<StaffProfileView> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, name: true, email: true, username: true, phone: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${dto.userId} not found`);
    }

    const existingUserProfile = await this.prisma.staffProfile.findUnique({
      where: { userId: dto.userId },
      select: { id: true },
    });
    if (existingUserProfile) {
      throw new ConflictException(`User ${dto.userId} already has a staff profile`);
    }

    const existingCode = await this.prisma.staffProfile.findFirst({
      where: { outletId, employeeCode: dto.employeeCode },
      select: { id: true },
    });
    if (existingCode) {
      throw new ConflictException(
        `Employee code '${dto.employeeCode}' already exists in this outlet`,
      );
    }

    if (dto.workScheduleId) {
      const schedule = await this.prisma.workSchedule.findFirst({
        where: { id: dto.workScheduleId, outletId, isActive: true },
        select: { id: true },
      });
      if (!schedule) {
        throw new NotFoundException(`WorkSchedule ${dto.workScheduleId} not found in outlet`);
      }
    }

    const created = await this.prisma.staffProfile.create({
      data: {
        userId: dto.userId,
        outletId,
        workScheduleId: dto.workScheduleId ?? null,
        employeeCode: dto.employeeCode,
        designation: dto.designation,
        department: dto.department ?? null,
        employmentType: dto.employmentType,
        joiningDate: new Date(`${dto.joiningDate.slice(0, 10)}T00:00:00.000Z`),
        emergencyContactName: dto.emergencyContactName ?? null,
        emergencyContactPhone: dto.emergencyContactPhone ?? null,
        bankAccountNumber: dto.bankAccountNumber ?? null,
        ifscCode: dto.ifscCode ?? null,
        panNumber: dto.panNumber ?? null,
        aadhaarLast4: dto.aadhaarLast4 ?? null,
        monthlySalary: dto.monthlySalary ? new Prisma.Decimal(dto.monthlySalary) : null,
        hourlyRate: dto.hourlyRate ? new Prisma.Decimal(dto.hourlyRate) : null,
        notes: dto.notes ?? null,
      },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, phone: true } },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'staff.profile.created',
      targetType: 'STAFF_PROFILE',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { userId: dto.userId, employeeCode: created.employeeCode },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toStaffProfileView(created, actor);
  }

  async findAll(outletId: string, query: ListStaffQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.StaffProfileWhereInput = { outletId };
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search) {
      where.OR = [
        { employeeCode: { contains: query.search, mode: 'insensitive' } },
        { designation: { contains: query.search, mode: 'insensitive' } },
        { user: { name: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.staffProfile.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, username: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.staffProfile.count({ where }),
    ]);

    return {
      items: rows.map((row) => toStaffProfileView(row, actor)),
      total,
      page,
      limit,
    };
  }

  async findOne(id: string, actor: AuthenticatedUser): Promise<StaffProfileView> {
    const profile = await this.prisma.staffProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, phone: true } },
      },
    });
    if (!profile) {
      throw new NotFoundException(`StaffProfile ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, profile.outletId);
    return toStaffProfileView(profile, actor);
  }

  async update(
    id: string,
    dto: UpdateStaffProfileDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<StaffProfileView> {
    const existing = await this.prisma.staffProfile.findUnique({
      where: { id },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`StaffProfile ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (dto.workScheduleId) {
      const schedule = await this.prisma.workSchedule.findFirst({
        where: { id: dto.workScheduleId, outletId: existing.outletId, isActive: true },
        select: { id: true },
      });
      if (!schedule) {
        throw new NotFoundException(`WorkSchedule ${dto.workScheduleId} not found in outlet`);
      }
    }

    const updated = await this.prisma.staffProfile.update({
      where: { id },
      data: {
        ...(dto.workScheduleId !== undefined && { workScheduleId: dto.workScheduleId }),
        ...(dto.designation !== undefined && { designation: dto.designation }),
        ...(dto.department !== undefined && { department: dto.department }),
        ...(dto.employmentType !== undefined && { employmentType: dto.employmentType }),
        ...(dto.relievingDate !== undefined && {
          relievingDate: new Date(`${dto.relievingDate.slice(0, 10)}T00:00:00.000Z`),
        }),
        ...(dto.emergencyContactName !== undefined && {
          emergencyContactName: dto.emergencyContactName,
        }),
        ...(dto.emergencyContactPhone !== undefined && {
          emergencyContactPhone: dto.emergencyContactPhone,
        }),
        ...(dto.bankAccountNumber !== undefined && { bankAccountNumber: dto.bankAccountNumber }),
        ...(dto.ifscCode !== undefined && { ifscCode: dto.ifscCode }),
        ...(dto.panNumber !== undefined && { panNumber: dto.panNumber }),
        ...(dto.aadhaarLast4 !== undefined && { aadhaarLast4: dto.aadhaarLast4 }),
        ...(dto.monthlySalary !== undefined && {
          monthlySalary: new Prisma.Decimal(dto.monthlySalary),
        }),
        ...(dto.hourlyRate !== undefined && { hourlyRate: new Prisma.Decimal(dto.hourlyRate) }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, phone: true } },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'staff.profile.updated',
      targetType: 'STAFF_PROFILE',
      targetId: id,
      status: 'SUCCESS',
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toStaffProfileView(updated, actor);
  }

  async deactivate(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<StaffProfileView> {
    const existing = await this.prisma.staffProfile.findUnique({
      where: { id },
      include: { outlet: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`StaffProfile ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    const updated = await this.prisma.staffProfile.update({
      where: { id },
      data: {
        isActive: false,
        relievingDate: existing.relievingDate ?? new Date(),
      },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, phone: true } },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.outlet.businessId,
      outletId: existing.outletId,
      action: 'staff.profile.deactivated',
      targetType: 'STAFF_PROFILE',
      targetId: id,
      status: 'SUCCESS',
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toStaffProfileView(updated, actor);
  }
}
