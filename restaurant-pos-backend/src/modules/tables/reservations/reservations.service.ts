import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  ReservationStatus,
  TableStatus,
  UserStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { CreateReservationDto } from '../dto/create-reservation.dto.js';
import type {
  CancelReservationDto,
  CompleteReservationDto,
  ListReservationsQueryDto,
  SeatReservationDto,
} from '../dto/reservation-actions.dto.js';
import {
  toReservationResponse,
  type ReservationResponseDto,
} from '../dto/reservation-response.dto.js';
import type { UpdateReservationDto } from '../dto/update-reservation.dto.js';
import type { PaginatedReservationsResult } from '../interfaces/reservation.interface.js';

const ACTIVE_RESERVATION_STATUSES: ReservationStatus[] = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.SEATED,
];

const NON_TERMINAL_RESERVATION_STATUSES: ReservationStatus[] = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
];

const DEFAULT_DURATION_MINUTES = 90;

const reservationInclude = {
  table: {
    select: {
      id: true,
      tableNumber: true,
      displayName: true,
      capacity: true,
      status: true,
      sectionId: true,
    },
  },
  assignedCaptain: {
    select: {
      id: true,
      name: true,
      username: true,
    },
  },
} satisfies Prisma.ReservationInclude;

type DbExecutor = PrismaService | Prisma.TransactionClient;

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  private async ensureOutletExists(outletId: string): Promise<{ id: string; businessId: string }> {
    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }
    return outlet;
  }

  private async getReservationInOutlet(db: DbExecutor, outletId: string, reservationId: string) {
    const reservation = await db.reservation.findFirst({
      where: { id: reservationId, outletId },
      include: reservationInclude,
    });
    if (!reservation) {
      throw new NotFoundException('Reservation not found in this outlet');
    }
    return reservation;
  }

  private async verifyCaptainAssignment(
    outletId: string,
    businessId: string,
    captainId: string,
  ): Promise<void> {
    const captain = await this.prisma.user.findUnique({
      where: { id: captainId },
      select: {
        id: true,
        status: true,
        outletAccesses: {
          where: { outletId, isActive: true },
          select: { id: true },
        },
        businessUsers: {
          where: { businessId, isActive: true },
          select: { id: true },
        },
      },
    });
    if (!captain) {
      throw new NotFoundException('Assigned captain user not found');
    }
    if (captain.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('Assigned captain user must be ACTIVE');
    }
    if (captain.outletAccesses.length === 0 && captain.businessUsers.length === 0) {
      throw new BadRequestException('Assigned captain must belong to this outlet or business');
    }
  }

  private async validateTableAssignmentAndOverlap(
    db: DbExecutor,
    params: {
      outletId: string;
      tableId: string;
      partySize: number;
      scheduledAt: Date;
      durationMinutes: number;
      excludeReservationId?: string;
      rejectOccupiedTable?: boolean;
    },
  ): Promise<{ id: string; status: TableStatus; capacity: number }> {
    const table = await db.table.findFirst({
      where: { id: params.tableId, outletId: params.outletId },
      select: { id: true, status: true, isActive: true, capacity: true },
    });
    if (!table) {
      throw new NotFoundException('Assigned table not found in this outlet');
    }
    if (!table.isActive || table.status === TableStatus.INACTIVE) {
      throw new ConflictException('Cannot assign an inactive table to a reservation');
    }
    if (params.rejectOccupiedTable && table.status === TableStatus.OCCUPIED) {
      throw new ConflictException('Selected table is currently OCCUPIED');
    }
    if (params.partySize > table.capacity) {
      throw new BadRequestException(
        `Party size (${params.partySize}) exceeds table capacity (${table.capacity})`,
      );
    }

    const windowStartMs = params.scheduledAt.getTime();
    const windowEndMs = windowStartMs + params.durationMinutes * 60_000;

    const existingForTable = await db.reservation.findMany({
      where: {
        outletId: params.outletId,
        tableId: params.tableId,
        status: { in: ACTIVE_RESERVATION_STATUSES },
        ...(params.excludeReservationId ? { id: { not: params.excludeReservationId } } : {}),
      },
      select: {
        id: true,
        scheduledAt: true,
        expectedDurationMinutes: true,
      },
    });

    const hasOverlap = existingForTable.some((other) => {
      const otherStartMs = other.scheduledAt.getTime();
      const otherEndMs = otherStartMs + other.expectedDurationMinutes * 60_000;
      return windowStartMs < otherEndMs && windowEndMs > otherStartMs;
    });

    if (hasOverlap) {
      throw new ConflictException(
        'Table already has an active or confirmed reservation overlapping this time window',
      );
    }

    return table;
  }

  async createReservation(
    outletId: string,
    dto: CreateReservationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    const scheduledAt = new Date(dto.scheduledAt);
    const durationMinutes = dto.expectedDurationMinutes ?? DEFAULT_DURATION_MINUTES;

    if (dto.tableId) {
      await this.validateTableAssignmentAndOverlap(this.prisma, {
        outletId,
        tableId: dto.tableId,
        partySize: dto.partySize,
        scheduledAt,
        durationMinutes,
        rejectOccupiedTable: true,
      });
    }

    if (dto.assignedCaptainId) {
      await this.verifyCaptainAssignment(outletId, outlet.businessId, dto.assignedCaptainId);
    }

    const created = await this.prisma.reservation.create({
      data: {
        outletId,
        tableId: dto.tableId ?? null,
        guestName: dto.guestName,
        guestPhone: dto.guestPhone,
        guestEmail: dto.guestEmail ?? null,
        partySize: dto.partySize,
        scheduledAt,
        expectedDurationMinutes: durationMinutes,
        status: ReservationStatus.PENDING,
        depositAmount: dto.depositAmount ? new Prisma.Decimal(dto.depositAmount) : null,
        depositPaid: dto.depositPaid ?? false,
        specialRequest: dto.specialRequest ?? null,
        internalNotes: dto.internalNotes ?? null,
        waitlistPosition: dto.waitlistPosition ?? null,
        assignedCaptainId: dto.assignedCaptainId ?? null,
        createdById: actor.id,
      },
      include: reservationInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'reservation.created',
      targetType: 'RESERVATION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        partySize: created.partySize,
        scheduledAt: created.scheduledAt.toISOString(),
        tableId: created.tableId,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toReservationResponse(created);
  }

  async listReservations(
    outletId: string,
    query: ListReservationsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedReservationsResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ReservationWhereInput = { outletId };

    if (query.status) {
      where.status = query.status;
    }
    if (query.tableId) {
      where.tableId = query.tableId;
    }
    if (query.sectionId) {
      where.table = { sectionId: query.sectionId };
    }
    if (query.waitlistOnly) {
      where.waitlistPosition = { not: null };
    }
    if (query.date) {
      const start = new Date(`${query.date}T00:00:00.000Z`);
      const end = new Date(`${query.date}T23:59:59.999Z`);
      where.scheduledAt = { gte: start, lte: end };
    } else if (query.startDate || query.endDate) {
      where.scheduledAt = {
        ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
        ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
      };
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { guestName: { contains: term, mode: 'insensitive' } },
        { guestPhone: { contains: term, mode: 'insensitive' } },
        { guestEmail: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.reservation.findMany({
        where,
        include: reservationInclude,
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.reservation.count({ where }),
    ]);

    return {
      items: items.map(toReservationResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getWaitlist(outletId: string, actor: AuthenticatedUser): Promise<ReservationResponseDto[]> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const waitlist = await this.prisma.reservation.findMany({
      where: {
        outletId,
        status: { in: NON_TERMINAL_RESERVATION_STATUSES },
        waitlistPosition: { not: null },
      },
      include: reservationInclude,
      orderBy: [{ waitlistPosition: 'asc' }, { scheduledAt: 'asc' }],
    });

    return waitlist.map(toReservationResponse);
  }

  async getReservationById(
    outletId: string,
    reservationId: string,
    actor: AuthenticatedUser,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);
    const reservation = await this.getReservationInOutlet(this.prisma, outletId, reservationId);
    return toReservationResponse(reservation);
  }

  async updateReservation(
    outletId: string,
    reservationId: string,
    dto: UpdateReservationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getReservationInOutlet(this.prisma, outletId, reservationId);

    if (!ACTIVE_RESERVATION_STATUSES.includes(existing.status)) {
      throw new ConflictException(
        `Cannot update reservation in terminal status '${existing.status}'`,
      );
    }

    const nextTableId = dto.tableId !== undefined ? dto.tableId : existing.tableId;
    const nextPartySize = dto.partySize ?? existing.partySize;
    const nextScheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : existing.scheduledAt;
    const nextDuration = dto.expectedDurationMinutes ?? existing.expectedDurationMinutes;

    if (nextTableId) {
      await this.validateTableAssignmentAndOverlap(this.prisma, {
        outletId,
        tableId: nextTableId,
        partySize: nextPartySize,
        scheduledAt: nextScheduledAt,
        durationMinutes: nextDuration,
        excludeReservationId: reservationId,
        rejectOccupiedTable: dto.tableId !== undefined && dto.tableId !== existing.tableId,
      });
    }

    if (dto.assignedCaptainId) {
      await this.verifyCaptainAssignment(outletId, outlet.businessId, dto.assignedCaptainId);
    }

    const updated = await this.prisma.reservation.update({
      where: { id: reservationId },
      data: {
        ...(dto.tableId !== undefined ? { tableId: dto.tableId } : {}),
        ...(dto.guestName !== undefined ? { guestName: dto.guestName } : {}),
        ...(dto.guestPhone !== undefined ? { guestPhone: dto.guestPhone } : {}),
        ...(dto.guestEmail !== undefined ? { guestEmail: dto.guestEmail } : {}),
        ...(dto.partySize !== undefined ? { partySize: dto.partySize } : {}),
        ...(dto.scheduledAt !== undefined ? { scheduledAt: nextScheduledAt } : {}),
        ...(dto.expectedDurationMinutes !== undefined
          ? { expectedDurationMinutes: dto.expectedDurationMinutes }
          : {}),
        ...(dto.depositAmount !== undefined
          ? {
              depositAmount: dto.depositAmount ? new Prisma.Decimal(dto.depositAmount) : null,
            }
          : {}),
        ...(dto.depositPaid !== undefined ? { depositPaid: dto.depositPaid } : {}),
        ...(dto.specialRequest !== undefined ? { specialRequest: dto.specialRequest } : {}),
        ...(dto.internalNotes !== undefined ? { internalNotes: dto.internalNotes } : {}),
        ...(dto.waitlistPosition !== undefined ? { waitlistPosition: dto.waitlistPosition } : {}),
        ...(dto.assignedCaptainId !== undefined
          ? { assignedCaptainId: dto.assignedCaptainId }
          : {}),
      },
      include: reservationInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'reservation.updated',
      targetType: 'RESERVATION',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        status: updated.status,
        tableId: updated.tableId,
        waitlistPosition: updated.waitlistPosition,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toReservationResponse(updated);
  }

  async confirmReservation(
    outletId: string,
    reservationId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getReservationInOutlet(this.prisma, outletId, reservationId);

    if (existing.status !== ReservationStatus.PENDING) {
      throw new ConflictException(
        `Only PENDING reservations can be confirmed (current status: ${existing.status})`,
      );
    }

    if (existing.tableId) {
      await this.validateTableAssignmentAndOverlap(this.prisma, {
        outletId,
        tableId: existing.tableId,
        partySize: existing.partySize,
        scheduledAt: existing.scheduledAt,
        durationMinutes: existing.expectedDurationMinutes,
        excludeReservationId: reservationId,
      });
    }

    const updated = await this.prisma.reservation.update({
      where: { id: reservationId },
      data: {
        status: ReservationStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
      include: reservationInclude,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'reservation.updated',
      targetType: 'RESERVATION',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { transition: 'CONFIRMED' },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toReservationResponse(updated);
  }

  async seatReservation(
    outletId: string,
    reservationId: string,
    dto: SeatReservationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    if (dto.assignedCaptainId) {
      await this.verifyCaptainAssignment(outletId, outlet.businessId, dto.assignedCaptainId);
    }

    const seated = await this.prisma.$transaction(async (tx) => {
      const existing = await this.getReservationInOutlet(tx, outletId, reservationId);

      if (!NON_TERMINAL_RESERVATION_STATUSES.includes(existing.status)) {
        throw new ConflictException(`Cannot seat reservation in status '${existing.status}'`);
      }

      const targetTableId = dto.tableId ?? existing.tableId;
      if (!targetTableId) {
        throw new BadRequestException('tableId is required to seat a reservation');
      }

      await this.validateTableAssignmentAndOverlap(tx, {
        outletId,
        tableId: targetTableId,
        partySize: existing.partySize,
        scheduledAt: existing.scheduledAt,
        durationMinutes: existing.expectedDurationMinutes,
        excludeReservationId: reservationId,
        rejectOccupiedTable: true,
      });

      await tx.table.update({
        where: { id: targetTableId },
        data: { status: TableStatus.OCCUPIED },
      });

      return tx.reservation.update({
        where: { id: reservationId },
        data: {
          status: ReservationStatus.SEATED,
          tableId: targetTableId,
          seatedAt: new Date(),
          waitlistPosition: null,
          ...(dto.assignedCaptainId !== undefined
            ? { assignedCaptainId: dto.assignedCaptainId }
            : {}),
        },
        include: reservationInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'table.status_changed',
      targetType: 'TABLE',
      targetId: seated.tableId,
      status: 'SUCCESS',
      metadata: {
        reservationId: seated.id,
        nextStatus: TableStatus.OCCUPIED,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    this.eventEmitter?.emit('table.status_changed', {
      tableId: seated.tableId,
      tableNumber: seated.table?.tableNumber ?? null,
      status: TableStatus.OCCUPIED,
      outletId,
    });

    return toReservationResponse(seated);
  }

  async completeReservation(
    outletId: string,
    reservationId: string,
    dto: CompleteReservationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    const nextTableStatus = dto.nextTableStatus ?? TableStatus.CLEANING;

    const completed = await this.prisma.$transaction(async (tx) => {
      const existing = await this.getReservationInOutlet(tx, outletId, reservationId);

      if (existing.status !== ReservationStatus.SEATED) {
        throw new ConflictException(
          `Only SEATED reservations can be completed (current status: ${existing.status})`,
        );
      }

      if (existing.tableId) {
        await tx.table.update({
          where: { id: existing.tableId },
          data: { status: nextTableStatus },
        });
      }

      return tx.reservation.update({
        where: { id: reservationId },
        data: {
          status: ReservationStatus.COMPLETED,
          completedAt: new Date(),
        },
        include: reservationInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'reservation.updated',
      targetType: 'RESERVATION',
      targetId: completed.id,
      status: 'SUCCESS',
      metadata: {
        transition: 'COMPLETED',
        tableId: completed.tableId,
        tableStatus: nextTableStatus,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    if (completed.tableId) {
      this.eventEmitter?.emit('table.status_changed', {
        tableId: completed.tableId,
        tableNumber: completed.table?.tableNumber ?? null,
        status: nextTableStatus,
        outletId,
      });
    }

    return toReservationResponse(completed);
  }

  private async closePreSeatReservation(
    outletId: string,
    reservationId: string,
    targetStatus: 'CANCELLED' | 'NO_SHOW',
    actor: AuthenticatedUser,
    meta: RequestMetadata,
    cancelReason?: string,
  ): Promise<ReservationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    const { closed, releasedTable } = await this.prisma.$transaction(async (tx) => {
      const existing = await this.getReservationInOutlet(tx, outletId, reservationId);
      let tableReleased: { id: string; tableNumber: string } | null = null;

      if (!NON_TERMINAL_RESERVATION_STATUSES.includes(existing.status)) {
        throw new ConflictException(
          `Cannot mark reservation as ${targetStatus} from status '${existing.status}'`,
        );
      }

      if (existing.tableId) {
        const linkedTable = await tx.table.findUnique({
          where: { id: existing.tableId },
          select: { status: true, tableNumber: true },
        });
        if (linkedTable?.status === TableStatus.RESERVED) {
          await tx.table.update({
            where: { id: existing.tableId },
            data: { status: TableStatus.AVAILABLE },
          });
          tableReleased = {
            id: existing.tableId,
            tableNumber: linkedTable.tableNumber,
          };
        }
      }

      const now = new Date();
      const updatedReservation = await tx.reservation.update({
        where: { id: reservationId },
        data: {
          status:
            targetStatus === 'CANCELLED' ? ReservationStatus.CANCELLED : ReservationStatus.NO_SHOW,
          waitlistPosition: null,
          ...(targetStatus === 'CANCELLED'
            ? { cancelledAt: now, cancelReason: cancelReason ?? null }
            : { noShowAt: now }),
        },
        include: reservationInclude,
      });

      return { closed: updatedReservation, releasedTable: tableReleased };
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: targetStatus === 'CANCELLED' ? 'reservation.cancelled' : 'reservation.updated',
      targetType: 'RESERVATION',
      targetId: closed.id,
      status: 'SUCCESS',
      metadata: {
        transition: targetStatus,
        ...(cancelReason ? { cancelReason } : {}),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    if (releasedTable) {
      this.eventEmitter?.emit('table.status_changed', {
        tableId: releasedTable.id,
        tableNumber: releasedTable.tableNumber,
        status: TableStatus.AVAILABLE,
        outletId,
      });
    }

    return toReservationResponse(closed);
  }

  async cancelReservation(
    outletId: string,
    reservationId: string,
    dto: CancelReservationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    return this.closePreSeatReservation(
      outletId,
      reservationId,
      'CANCELLED',
      actor,
      meta,
      dto.cancelReason,
    );
  }

  async markNoShow(
    outletId: string,
    reservationId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ReservationResponseDto> {
    return this.closePreSeatReservation(outletId, reservationId, 'NO_SHOW', actor, meta);
  }
}
