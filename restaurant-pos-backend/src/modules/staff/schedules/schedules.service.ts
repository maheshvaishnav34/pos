import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { CreateWorkScheduleDto } from '../dto/schedule.dto.js';

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async create(outletId: string, dto: CreateWorkScheduleDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    return this.prisma.workSchedule.create({
      data: {
        outletId,
        name: dto.name,
        shiftType: dto.shiftType,
        startTime: dto.startTime,
        endTime: dto.endTime,
        breakDurationMinutes: dto.breakDurationMinutes ?? 30,
        daysOfWeek: dto.daysOfWeek,
      },
    });
  }

  async findAll(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    return this.prisma.workSchedule.findMany({
      where: { outletId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}
