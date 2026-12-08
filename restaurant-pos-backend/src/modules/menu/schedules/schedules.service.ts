import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuDayOfWeek,
  MenuScheduleType,
  type MenuSchedule,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  CreateMenuScheduleDto,
  ListMenuSchedulesQueryDto,
  MenuScheduleResponseDto,
  UpdateMenuScheduleDto,
} from './dto/schedule.dto.js';

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

const DAY_TO_INDEX: Record<MenuDayOfWeek, number> = {
  [MenuDayOfWeek.SUNDAY]: 0,
  [MenuDayOfWeek.MONDAY]: 1,
  [MenuDayOfWeek.TUESDAY]: 2,
  [MenuDayOfWeek.WEDNESDAY]: 3,
  [MenuDayOfWeek.THURSDAY]: 4,
  [MenuDayOfWeek.FRIDAY]: 5,
  [MenuDayOfWeek.SATURDAY]: 6,
};

const WEEKDAY_SHORT_TO_DAY: Record<string, MenuDayOfWeek> = {
  Sun: MenuDayOfWeek.SUNDAY,
  Mon: MenuDayOfWeek.MONDAY,
  Tue: MenuDayOfWeek.TUESDAY,
  Wed: MenuDayOfWeek.WEDNESDAY,
  Thu: MenuDayOfWeek.THURSDAY,
  Fri: MenuDayOfWeek.FRIDAY,
  Sat: MenuDayOfWeek.SATURDAY,
};

const PREVIOUS_DAY: Record<MenuDayOfWeek, MenuDayOfWeek> = {
  [MenuDayOfWeek.SUNDAY]: MenuDayOfWeek.SATURDAY,
  [MenuDayOfWeek.MONDAY]: MenuDayOfWeek.SUNDAY,
  [MenuDayOfWeek.TUESDAY]: MenuDayOfWeek.MONDAY,
  [MenuDayOfWeek.WEDNESDAY]: MenuDayOfWeek.TUESDAY,
  [MenuDayOfWeek.THURSDAY]: MenuDayOfWeek.WEDNESDAY,
  [MenuDayOfWeek.FRIDAY]: MenuDayOfWeek.THURSDAY,
  [MenuDayOfWeek.SATURDAY]: MenuDayOfWeek.FRIDAY,
};

export interface ZonedClockParts {
  dayOfWeek: MenuDayOfWeek;
  minuteOfDay: number;
  timeZone: string;
}

export function parseTimeToMinutes(timeStr: string): number {
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new BadRequestException(`Invalid HH:MM time string: ${timeStr}`);
  }
  return hours * 60 + minutes;
}

export function getZonedClockParts(date: Date, timeZone: string): ZonedClockParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minuteStr = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const hour = Number(hourStr) % 24;
  const minute = Number(minuteStr);

  return {
    dayOfWeek: WEEKDAY_SHORT_TO_DAY[weekday] ?? MenuDayOfWeek.MONDAY,
    minuteOfDay: hour * 60 + minute,
    timeZone,
  };
}

export function expandWeeklyIntervals(
  daysOfWeek: MenuDayOfWeek[],
  startTime: string,
  endTime: string,
): Array<[number, number]> {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const intervals: Array<[number, number]> = [];

  for (const day of daysOfWeek) {
    const dayOffset = DAY_TO_INDEX[day] * MINUTES_PER_DAY;
    const rawStart = dayOffset + startMin;
    const rawEnd = endMin > startMin ? dayOffset + endMin : dayOffset + MINUTES_PER_DAY + endMin;

    if (rawEnd <= MINUTES_PER_WEEK) {
      intervals.push([rawStart, rawEnd]);
    } else {
      intervals.push([rawStart, MINUTES_PER_WEEK]);
      intervals.push([0, rawEnd - MINUTES_PER_WEEK]);
    }
  }

  return intervals;
}

export function doScheduleWindowsOverlap(
  a: {
    daysOfWeek: MenuDayOfWeek[];
    startTime: string;
    endTime: string;
    validFrom: Date | null;
    validTo: Date | null;
  },
  b: {
    daysOfWeek: MenuDayOfWeek[];
    startTime: string;
    endTime: string;
    validFrom: Date | null;
    validTo: Date | null;
  },
): boolean {
  if (a.validFrom && b.validTo && a.validFrom.getTime() > b.validTo.getTime()) {
    return false;
  }
  if (b.validFrom && a.validTo && b.validFrom.getTime() > a.validTo.getTime()) {
    return false;
  }

  const intervalsA = expandWeeklyIntervals(a.daysOfWeek, a.startTime, a.endTime);
  const intervalsB = expandWeeklyIntervals(b.daysOfWeek, b.startTime, b.endTime);

  for (const [startA, endA] of intervalsA) {
    for (const [startB, endB] of intervalsB) {
      if (startA < endB && startB < endA) {
        return true;
      }
    }
  }
  return false;
}

export function isScheduleActiveAt(
  schedule: Pick<
    MenuSchedule,
    'daysOfWeek' | 'startTime' | 'endTime' | 'validFrom' | 'validTo' | 'isActive'
  >,
  atUtc: Date,
  timeZone: string,
): boolean {
  if (!schedule.isActive) {
    return false;
  }
  if (schedule.validFrom && atUtc.getTime() < schedule.validFrom.getTime()) {
    return false;
  }
  if (schedule.validTo && atUtc.getTime() > schedule.validTo.getTime()) {
    return false;
  }

  const { dayOfWeek, minuteOfDay } = getZonedClockParts(atUtc, timeZone);
  const startMin = parseTimeToMinutes(schedule.startTime);
  const endMin = parseTimeToMinutes(schedule.endTime);

  if (endMin > startMin) {
    return (
      schedule.daysOfWeek.includes(dayOfWeek) && minuteOfDay >= startMin && minuteOfDay < endMin
    );
  }

  // Overnight window (e.g. 22:00 -> 02:00): matches either today >= startMin or yesterday < endMin.
  const prevDay = PREVIOUS_DAY[dayOfWeek];
  return (
    (schedule.daysOfWeek.includes(dayOfWeek) && minuteOfDay >= startMin) ||
    (schedule.daysOfWeek.includes(prevDay) && minuteOfDay < endMin)
  );
}

function toScheduleResponse(schedule: MenuSchedule): MenuScheduleResponseDto {
  const startMin = parseTimeToMinutes(schedule.startTime);
  const endMin = parseTimeToMinutes(schedule.endTime);
  return {
    id: schedule.id,
    businessId: schedule.businessId,
    outletId: schedule.outletId,
    categoryId: schedule.categoryId,
    menuItemId: schedule.menuItemId,
    name: schedule.name,
    scheduleType: schedule.scheduleType,
    daysOfWeek: schedule.daysOfWeek,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    isOvernight: endMin < startMin,
    validFrom: schedule.validFrom,
    validTo: schedule.validTo,
    overridePrice:
      schedule.overridePrice !== null ? formatDecimalMoney(schedule.overridePrice) : null,
    isActive: schedule.isActive,
    createdAt: schedule.createdAt,
    updatedAt: schedule.updatedAt,
  };
}

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async create(
    dto: CreateMenuScheduleDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
    forcedType?: MenuScheduleType,
  ): Promise<MenuScheduleResponseDto> {
    const scheduleType = forcedType ?? dto.scheduleType ?? MenuScheduleType.AVAILABILITY;
    const requireBusinessWide = !dto.outletId;
    let businessId: string;

    if (dto.outletId) {
      const outlet = await this.menuContext.resolveOutletWithAccess(
        actor,
        dto.outletId,
        dto.businessId,
        meta,
      );
      businessId = outlet.businessId;
    } else {
      businessId = await this.menuContext.resolveBusinessIdForActor(
        actor,
        dto.businessId,
        requireBusinessWide,
        meta,
      );
    }

    const categoryId = dto.categoryId ?? null;
    const menuItemId = dto.menuItemId ?? null;
    if (categoryId && menuItemId) {
      throw new BadRequestException(
        'A schedule can target either categoryId or menuItemId, not both simultaneously',
      );
    }

    await this.assertTargetOwnership(businessId, categoryId, menuItemId);

    const startMin = parseTimeToMinutes(dto.startTime);
    const endMin = parseTimeToMinutes(dto.endTime);
    if (startMin === endMin) {
      throw new BadRequestException('startTime and endTime cannot be equal');
    }

    const validFrom = dto.validFrom ? new Date(dto.validFrom) : null;
    const validTo = dto.validTo ? new Date(dto.validTo) : null;
    if (validFrom && validTo && validFrom.getTime() > validTo.getTime()) {
      throw new BadRequestException('validFrom must be earlier than or equal to validTo');
    }

    let overridePriceDecimal: Prisma.Decimal | null = null;
    if (scheduleType === MenuScheduleType.PRICING) {
      if (dto.overridePrice === undefined) {
        throw new BadRequestException('overridePrice is required for PRICING schedules');
      }
      overridePriceDecimal = parseNonNegativeDecimal(dto.overridePrice, 'overridePrice');
    } else if (dto.overridePrice !== undefined) {
      throw new BadRequestException('overridePrice is only valid for PRICING schedules');
    }

    const isActive = dto.isActive ?? true;
    if (isActive) {
      await this.assertNoOverlap({
        businessId,
        outletId: dto.outletId ?? null,
        categoryId,
        menuItemId,
        scheduleType,
        daysOfWeek: dto.daysOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        validFrom,
        validTo,
      });
    }

    const created = await this.prisma.menuSchedule.create({
      data: {
        businessId,
        outletId: dto.outletId ?? null,
        categoryId,
        menuItemId,
        name: dto.name.trim(),
        scheduleType,
        daysOfWeek: dto.daysOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        validFrom,
        validTo,
        overridePrice: overridePriceDecimal,
        isActive,
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      outletId: dto.outletId ?? null,
      action: 'MENU.SCHEDULE_CREATED',
      targetType: 'MENU_SCHEDULE',
      targetId: created.id,
      metadata: {
        scheduleType,
        startTime: created.startTime,
        endTime: created.endTime,
      },
      meta,
    });

    return toScheduleResponse(created);
  }

  async list(
    query: ListMenuSchedulesQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuScheduleResponseDto[]> {
    let businessId: string;
    if (query.outletId) {
      const outlet = await this.menuContext.resolveOutletWithAccess(
        actor,
        query.outletId,
        query.businessId,
        meta,
      );
      businessId = outlet.businessId;
    } else {
      businessId = await this.menuContext.resolveBusinessIdForActor(
        actor,
        query.businessId,
        false,
        meta,
      );
    }

    const schedules = await this.prisma.menuSchedule.findMany({
      where: {
        businessId,
        ...(query.outletId ? { outletId: query.outletId } : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.menuItemId ? { menuItemId: query.menuItemId } : {}),
        ...(query.scheduleType ? { scheduleType: query.scheduleType } : {}),
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return schedules.map(toScheduleResponse);
  }

  async update(
    id: string,
    dto: UpdateMenuScheduleDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuScheduleResponseDto> {
    const existing = await this.prisma.menuSchedule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu schedule not found');
    }

    const nextOutletId = dto.outletId !== undefined ? dto.outletId : existing.outletId;
    if (nextOutletId) {
      await this.menuContext.resolveOutletWithAccess(
        actor,
        nextOutletId,
        existing.businessId,
        meta,
      );
    } else {
      await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);
    }

    const nextCategoryId = dto.categoryId !== undefined ? dto.categoryId : existing.categoryId;
    const nextMenuItemId = dto.menuItemId !== undefined ? dto.menuItemId : existing.menuItemId;
    if (nextCategoryId && nextMenuItemId) {
      throw new BadRequestException(
        'A schedule can target either categoryId or menuItemId, not both simultaneously',
      );
    }

    await this.assertTargetOwnership(existing.businessId, nextCategoryId, nextMenuItemId);

    const nextStartTime = dto.startTime ?? existing.startTime;
    const nextEndTime = dto.endTime ?? existing.endTime;
    if (parseTimeToMinutes(nextStartTime) === parseTimeToMinutes(nextEndTime)) {
      throw new BadRequestException('startTime and endTime cannot be equal');
    }

    const nextValidFrom =
      dto.validFrom !== undefined
        ? dto.validFrom
          ? new Date(dto.validFrom)
          : null
        : existing.validFrom;
    const nextValidTo =
      dto.validTo !== undefined ? (dto.validTo ? new Date(dto.validTo) : null) : existing.validTo;
    if (nextValidFrom && nextValidTo && nextValidFrom.getTime() > nextValidTo.getTime()) {
      throw new BadRequestException('validFrom must be earlier than or equal to validTo');
    }

    let nextOverridePrice = existing.overridePrice;
    if (dto.overridePrice !== undefined) {
      if (existing.scheduleType !== MenuScheduleType.PRICING && dto.overridePrice !== null) {
        throw new BadRequestException('overridePrice is only valid for PRICING schedules');
      }
      nextOverridePrice =
        dto.overridePrice !== null
          ? parseNonNegativeDecimal(dto.overridePrice, 'overridePrice')
          : null;
    }
    if (existing.scheduleType === MenuScheduleType.PRICING && nextOverridePrice === null) {
      throw new BadRequestException('overridePrice is required for PRICING schedules');
    }

    const nextDays = dto.daysOfWeek ?? existing.daysOfWeek;
    const nextIsActive = dto.isActive ?? existing.isActive;
    if (nextIsActive) {
      await this.assertNoOverlap({
        businessId: existing.businessId,
        outletId: nextOutletId ?? null,
        categoryId: nextCategoryId ?? null,
        menuItemId: nextMenuItemId ?? null,
        scheduleType: existing.scheduleType,
        daysOfWeek: nextDays,
        startTime: nextStartTime,
        endTime: nextEndTime,
        validFrom: nextValidFrom,
        validTo: nextValidTo,
        excludeId: id,
      });
    }

    const updated = await this.prisma.menuSchedule.update({
      where: { id },
      data: {
        ...(dto.outletId !== undefined ? { outletId: dto.outletId } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.menuItemId !== undefined ? { menuItemId: dto.menuItemId } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.daysOfWeek !== undefined ? { daysOfWeek: dto.daysOfWeek } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.validFrom !== undefined ? { validFrom: nextValidFrom } : {}),
        ...(dto.validTo !== undefined ? { validTo: nextValidTo } : {}),
        ...(dto.overridePrice !== undefined ? { overridePrice: nextOverridePrice } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: updated.outletId,
      action: 'MENU.SCHEDULE_UPDATED',
      targetType: 'MENU_SCHEDULE',
      targetId: id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toScheduleResponse(updated);
  }

  async delete(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.menuSchedule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu schedule not found');
    }

    if (existing.outletId) {
      await this.menuContext.resolveOutletWithAccess(
        actor,
        existing.outletId,
        existing.businessId,
        meta,
      );
    } else {
      await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);
    }

    await this.prisma.menuSchedule.delete({ where: { id } });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'MENU.SCHEDULE_DELETED',
      targetType: 'MENU_SCHEDULE',
      targetId: id,
      metadata: { name: existing.name },
      meta,
    });

    return { deleted: true, id };
  }

  private async assertTargetOwnership(
    businessId: string,
    categoryId: string | null,
    menuItemId: string | null,
  ): Promise<void> {
    if (categoryId) {
      const cat = await this.prisma.menuCategory.findUnique({
        where: { id: categoryId },
        select: { id: true, businessId: true },
      });
      if (!cat) {
        throw new NotFoundException('Menu category not found');
      }
      if (cat.businessId !== businessId) {
        throw new BadRequestException('Category does not belong to the specified business');
      }
    }

    if (menuItemId) {
      const item = await this.prisma.menuItem.findUnique({
        where: { id: menuItemId },
        select: { id: true, businessId: true },
      });
      if (!item) {
        throw new NotFoundException('Menu item not found');
      }
      if (item.businessId !== businessId) {
        throw new BadRequestException('Menu item does not belong to the specified business');
      }
    }
  }

  private async assertNoOverlap(input: {
    businessId: string;
    outletId: string | null;
    categoryId: string | null;
    menuItemId: string | null;
    scheduleType: MenuScheduleType;
    daysOfWeek: MenuDayOfWeek[];
    startTime: string;
    endTime: string;
    validFrom: Date | null;
    validTo: Date | null;
    excludeId?: string;
  }): Promise<void> {
    const existing = await this.prisma.menuSchedule.findMany({
      where: {
        businessId: input.businessId,
        outletId: input.outletId,
        categoryId: input.categoryId,
        menuItemId: input.menuItemId,
        scheduleType: input.scheduleType,
        isActive: true,
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      },
    });

    for (const candidate of existing) {
      if (doScheduleWindowsOverlap(input, candidate)) {
        throw new ConflictException(
          `Schedule overlaps with existing active schedule '${candidate.name}' (${candidate.startTime}-${candidate.endTime})`,
        );
      }
    }
  }
}
