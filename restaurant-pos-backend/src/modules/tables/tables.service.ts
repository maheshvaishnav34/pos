import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma, ReservationStatus, TableStatus } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { CreateFloorSectionDto } from './dto/create-floor-section.dto.js';
import type { CreateTableDto } from './dto/create-table.dto.js';
import {
  toFloorSectionResponse,
  toTableResponse,
  type FloorSectionResponseDto,
  type TableResponseDto,
} from './dto/table-response.dto.js';
import type { UpdateFloorSectionDto } from './dto/update-floor-section.dto.js';
import type { ListTablesQueryDto, UpdateTableStatusDto } from './dto/update-table-status.dto.js';
import type { UpdateTableDto } from './dto/update-table.dto.js';
import type { SectionDeletionResult, TableDeletionResult } from './interfaces/table.interface.js';

const ACTIVE_RESERVATION_STATUSES: ReservationStatus[] = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.SEATED,
];

@Injectable()
export class TablesService {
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

  private async getSectionInOutlet(outletId: string, sectionId: string) {
    const section = await this.prisma.floorSection.findFirst({
      where: { id: sectionId, outletId },
      include: { _count: { select: { tables: true } } },
    });
    if (!section) {
      throw new NotFoundException('Floor section not found in this outlet');
    }
    return section;
  }

  private async getTableInOutlet(outletId: string, tableId: string) {
    const table = await this.prisma.table.findFirst({
      where: { id: tableId, outletId },
      include: {
        section: {
          select: { id: true, name: true, sortOrder: true },
        },
        reservations: {
          where: { status: { in: ACTIVE_RESERVATION_STATUSES } },
          orderBy: [{ status: 'desc' }, { scheduledAt: 'asc' }],
          take: 1,
          select: {
            id: true,
            guestName: true,
            guestPhone: true,
            partySize: true,
            scheduledAt: true,
            status: true,
          },
        },
      },
    });
    if (!table) {
      throw new NotFoundException('Table not found in this outlet');
    }
    return table;
  }

  private assertValidCapacityRange(minCapacity: number, capacity: number): void {
    if (minCapacity > capacity) {
      throw new BadRequestException('Minimum capacity cannot exceed maximum capacity');
    }
  }

  async createSection(
    outletId: string,
    dto: CreateFloorSectionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<FloorSectionResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    const existing = await this.prisma.floorSection.findFirst({
      where: {
        outletId,
        name: { equals: dto.name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Floor section '${dto.name}' already exists in this outlet`);
    }

    const created = await this.prisma.floorSection.create({
      data: {
        outletId,
        name: dto.name,
        description: dto.description ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
      include: { _count: { select: { tables: true } } },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'FLOOR_SECTION.CREATED',
      targetType: 'FLOOR_SECTION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { name: created.name, sortOrder: created.sortOrder },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toFloorSectionResponse(created);
  }

  async listSections(
    outletId: string,
    actor: AuthenticatedUser,
  ): Promise<FloorSectionResponseDto[]> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const sections = await this.prisma.floorSection.findMany({
      where: { outletId },
      include: { _count: { select: { tables: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return sections.map(toFloorSectionResponse);
  }

  async updateSection(
    outletId: string,
    sectionId: string,
    dto: UpdateFloorSectionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<FloorSectionResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getSectionInOutlet(outletId, sectionId);

    if (dto.name !== undefined && dto.name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await this.prisma.floorSection.findFirst({
        where: {
          outletId,
          id: { not: sectionId },
          name: { equals: dto.name, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(`Floor section '${dto.name}' already exists in this outlet`);
      }
    }

    const updated = await this.prisma.floorSection.update({
      where: { id: sectionId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: { _count: { select: { tables: true } } },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'FLOOR_SECTION.UPDATED',
      targetType: 'FLOOR_SECTION',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { name: updated.name, isActive: updated.isActive },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toFloorSectionResponse(updated);
  }

  async deleteSection(
    outletId: string,
    sectionId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<SectionDeletionResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getSectionInOutlet(outletId, sectionId);

    const tableCount =
      existing._count?.tables ??
      (await this.prisma.table.count({
        where: { outletId, sectionId },
      }));

    if (tableCount > 0) {
      throw new ConflictException(
        'Cannot delete floor section that still has tables; move or remove tables first',
      );
    }

    await this.prisma.floorSection.delete({ where: { id: sectionId } });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'FLOOR_SECTION.DELETED',
      targetType: 'FLOOR_SECTION',
      targetId: sectionId,
      status: 'SUCCESS',
      metadata: { name: existing.name },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { deleted: true, id: sectionId, outletId };
  }

  async createTable(
    outletId: string,
    dto: CreateTableDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TableResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    await this.getSectionInOutlet(outletId, dto.sectionId);

    const minCapacity = dto.minCapacity ?? 1;
    this.assertValidCapacityRange(minCapacity, dto.capacity);

    const duplicate = await this.prisma.table.findFirst({
      where: {
        outletId,
        tableNumber: { equals: dto.tableNumber, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Table '${dto.tableNumber}' already exists in this outlet`);
    }

    const isActive = dto.isActive ?? true;
    const status = dto.status ?? (isActive ? TableStatus.AVAILABLE : TableStatus.INACTIVE);

    const created = await this.prisma.table.create({
      data: {
        outletId,
        sectionId: dto.sectionId,
        tableNumber: dto.tableNumber,
        displayName: dto.displayName ?? null,
        capacity: dto.capacity,
        minCapacity,
        status,
        shape: dto.shape ?? null,
        positionX: dto.positionX ?? null,
        positionY: dto.positionY ?? null,
        isActive,
      },
      include: {
        section: { select: { id: true, name: true, sortOrder: true } },
        reservations: {
          where: { status: { in: ACTIVE_RESERVATION_STATUSES } },
          take: 1,
          select: {
            id: true,
            guestName: true,
            guestPhone: true,
            partySize: true,
            scheduledAt: true,
            status: true,
          },
        },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'TABLE.CREATED',
      targetType: 'TABLE',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { tableNumber: created.tableNumber, capacity: created.capacity },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toTableResponse(created);
  }

  async listTables(
    outletId: string,
    query: ListTablesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<TableResponseDto[]> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const where: Prisma.TableWhereInput = { outletId };
    if (query.sectionId) {
      where.sectionId = query.sectionId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { tableNumber: { contains: term, mode: 'insensitive' } },
        { displayName: { contains: term, mode: 'insensitive' } },
      ];
    }

    const tables = await this.prisma.table.findMany({
      where,
      include: {
        section: { select: { id: true, name: true, sortOrder: true } },
        reservations: {
          where: { status: { in: ACTIVE_RESERVATION_STATUSES } },
          orderBy: [{ status: 'desc' }, { scheduledAt: 'asc' }],
          take: 1,
          select: {
            id: true,
            guestName: true,
            guestPhone: true,
            partySize: true,
            scheduledAt: true,
            status: true,
          },
        },
      },
      orderBy: [{ section: { sortOrder: 'asc' } }, { tableNumber: 'asc' }],
    });

    return tables.map(toTableResponse);
  }

  async getTableById(
    outletId: string,
    tableId: string,
    actor: AuthenticatedUser,
  ): Promise<TableResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);
    const table = await this.getTableInOutlet(outletId, tableId);
    return toTableResponse(table);
  }

  async updateTable(
    outletId: string,
    tableId: string,
    dto: UpdateTableDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TableResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getTableInOutlet(outletId, tableId);

    if (dto.sectionId !== undefined && dto.sectionId !== existing.sectionId) {
      await this.getSectionInOutlet(outletId, dto.sectionId);
    }

    const nextCapacity = dto.capacity ?? existing.capacity;
    const nextMinCapacity = dto.minCapacity ?? existing.minCapacity;
    this.assertValidCapacityRange(nextMinCapacity, nextCapacity);

    if (
      dto.tableNumber !== undefined &&
      dto.tableNumber.toLowerCase() !== existing.tableNumber.toLowerCase()
    ) {
      const duplicate = await this.prisma.table.findFirst({
        where: {
          outletId,
          id: { not: tableId },
          tableNumber: { equals: dto.tableNumber, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(`Table '${dto.tableNumber}' already exists in this outlet`);
      }
    }

    if (dto.isActive === false && existing.status === TableStatus.OCCUPIED) {
      throw new ConflictException('Cannot deactivate a currently occupied table');
    }

    const updated = await this.prisma.table.update({
      where: { id: tableId },
      data: {
        ...(dto.sectionId !== undefined ? { sectionId: dto.sectionId } : {}),
        ...(dto.tableNumber !== undefined ? { tableNumber: dto.tableNumber } : {}),
        ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.minCapacity !== undefined ? { minCapacity: dto.minCapacity } : {}),
        ...(dto.shape !== undefined ? { shape: dto.shape } : {}),
        ...(dto.positionX !== undefined ? { positionX: dto.positionX } : {}),
        ...(dto.positionY !== undefined ? { positionY: dto.positionY } : {}),
        ...(dto.isActive !== undefined
          ? {
              isActive: dto.isActive,
              status: dto.isActive
                ? existing.status === TableStatus.INACTIVE
                  ? TableStatus.AVAILABLE
                  : existing.status
                : TableStatus.INACTIVE,
            }
          : {}),
      },
      include: {
        section: { select: { id: true, name: true, sortOrder: true } },
        reservations: {
          where: { status: { in: ACTIVE_RESERVATION_STATUSES } },
          orderBy: [{ status: 'desc' }, { scheduledAt: 'asc' }],
          take: 1,
          select: {
            id: true,
            guestName: true,
            guestPhone: true,
            partySize: true,
            scheduledAt: true,
            status: true,
          },
        },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'TABLE.UPDATED',
      targetType: 'TABLE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { tableNumber: updated.tableNumber, capacity: updated.capacity },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toTableResponse(updated);
  }

  async updateTableStatus(
    outletId: string,
    tableId: string,
    dto: UpdateTableStatusDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TableResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getTableInOutlet(outletId, tableId);

    if (!existing.isActive && dto.status !== TableStatus.INACTIVE) {
      throw new ConflictException('Reactivate the table before changing its operational status');
    }

    if (dto.status === TableStatus.INACTIVE && existing.status === TableStatus.OCCUPIED) {
      throw new ConflictException('Cannot set an occupied table to INACTIVE');
    }

    const updated = await this.prisma.table.update({
      where: { id: tableId },
      data: {
        status: dto.status,
        ...(dto.status === TableStatus.INACTIVE ? { isActive: false } : {}),
      },
      include: {
        section: { select: { id: true, name: true, sortOrder: true } },
        reservations: {
          where: { status: { in: ACTIVE_RESERVATION_STATUSES } },
          orderBy: [{ status: 'desc' }, { scheduledAt: 'asc' }],
          take: 1,
          select: {
            id: true,
            guestName: true,
            guestPhone: true,
            partySize: true,
            scheduledAt: true,
            status: true,
          },
        },
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'table.status_changed',
      targetType: 'TABLE',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: {
        tableNumber: updated.tableNumber,
        previousStatus: existing.status,
        nextStatus: updated.status,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    this.eventEmitter?.emit('table.status_changed', {
      tableId: updated.id,
      tableNumber: updated.tableNumber,
      status: updated.status,
      outletId,
    });

    return toTableResponse(updated);
  }

  async removeTable(
    outletId: string,
    tableId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TableDeletionResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getTableInOutlet(outletId, tableId);

    if (existing.status === TableStatus.OCCUPIED) {
      throw new ConflictException('Cannot remove an occupied table');
    }

    const activeReservationCount = await this.prisma.reservation.count({
      where: {
        tableId,
        status: { in: ACTIVE_RESERVATION_STATUSES },
      },
    });
    if (activeReservationCount > 0) {
      throw new ConflictException(
        'Cannot remove table because it has active reservations assigned',
      );
    }

    await this.prisma.table.update({
      where: { id: tableId },
      data: {
        isActive: false,
        status: TableStatus.INACTIVE,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'TABLE.DEACTIVATED',
      targetType: 'TABLE',
      targetId: tableId,
      status: 'SUCCESS',
      metadata: { tableNumber: existing.tableNumber },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { deactivated: true, id: tableId, outletId };
  }
}
