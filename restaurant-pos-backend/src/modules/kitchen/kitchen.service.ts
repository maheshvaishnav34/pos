import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { KotStatus, OrderStatus } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { kotDetailInclude, toKotResponse } from '../orders/dto/order-response.dto.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { CreateStationDto } from './dto/create-station.dto.js';
import {
  toKitchenStationResponse,
  type KdsBootstrapQueryDto,
  type KitchenStationResponseDto,
} from './dto/kitchen-response.dto.js';
import type { UpdateStationDto } from './dto/update-station.dto.js';
import type { KdsBootstrapPayload } from './interfaces/kds-screen.interface.js';
import type {
  StationDeletionResult,
  StationRoutingResult,
} from './interfaces/station.interface.js';

@Injectable()
export class KitchenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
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

  private async getStationInOutletOrThrow(outletId: string, stationId: string) {
    const station = await this.prisma.kitchenStation.findFirst({
      where: { id: stationId, outletId },
    });
    if (!station) {
      throw new NotFoundException('Kitchen station not found in this outlet');
    }
    return station;
  }

  private async validateItemCategoriesInBusiness(
    businessId: string,
    categoryIds: string[],
  ): Promise<string[]> {
    const unique = Array.from(new Set(categoryIds));
    if (unique.length === 0) {
      return [];
    }

    const found = await this.prisma.menuCategory.findMany({
      where: { id: { in: unique }, businessId },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw new BadRequestException(
        'One or more itemCategories do not belong to the outlet business',
      );
    }

    return unique;
  }

  async createStation(
    outletId: string,
    dto: CreateStationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KitchenStationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);

    const existing = await this.prisma.kitchenStation.findFirst({
      where: { outletId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Kitchen station '${dto.code}' already exists in this outlet`);
    }

    const validatedCategories = await this.validateItemCategoriesInBusiness(
      outlet.businessId,
      dto.itemCategories ?? [],
    );

    const created = await this.prisma.kitchenStation.create({
      data: {
        outletId,
        name: dto.name,
        code: dto.code,
        itemCategories: validatedCategories,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'kitchen.station_created',
      targetType: 'KITCHEN_STATION',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { code: created.code, name: created.name, itemCategories: created.itemCategories },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toKitchenStationResponse(created);
  }

  async listStations(
    outletId: string,
    actor: AuthenticatedUser,
  ): Promise<KitchenStationResponseDto[]> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const stations = await this.prisma.kitchenStation.findMany({
      where: { outletId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return stations.map(toKitchenStationResponse);
  }

  async updateStation(
    outletId: string,
    stationId: string,
    dto: UpdateStationDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<KitchenStationResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    await this.getStationInOutletOrThrow(outletId, stationId);

    if (dto.code) {
      const duplicate = await this.prisma.kitchenStation.findFirst({
        where: {
          outletId,
          code: dto.code,
          id: { not: stationId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(`Kitchen station '${dto.code}' already exists in this outlet`);
      }
    }

    const validatedCategories =
      dto.itemCategories !== undefined
        ? await this.validateItemCategoriesInBusiness(outlet.businessId, dto.itemCategories)
        : undefined;

    const updated = await this.prisma.kitchenStation.update({
      where: { id: stationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(validatedCategories !== undefined ? { itemCategories: validatedCategories } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'kitchen.station_updated',
      targetType: 'KITCHEN_STATION',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { code: updated.code, isActive: updated.isActive },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toKitchenStationResponse(updated);
  }

  async deleteStation(
    outletId: string,
    stationId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<StationDeletionResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.ensureOutletExists(outletId);
    const existing = await this.getStationInOutletOrThrow(outletId, stationId);

    await this.prisma.kitchenStation.delete({
      where: { id: stationId },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'kitchen.station_deleted',
      targetType: 'KITCHEN_STATION',
      targetId: stationId,
      status: 'SUCCESS',
      metadata: { code: existing.code },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { deleted: true, id: stationId, outletId };
  }

  async resolveTargetStationsForKot(
    outletId: string,
    explicitStationCode: string | null | undefined,
    categoryIds: Array<string | null | undefined>,
  ): Promise<StationRoutingResult> {
    if (explicitStationCode?.trim()) {
      return {
        stationCodes: [explicitStationCode.trim().toUpperCase()],
        matchedBy: 'EXPLICIT',
      };
    }

    const validCategories = new Set(
      categoryIds.filter((c): c is string => typeof c === 'string' && c.length > 0),
    );
    if (validCategories.size === 0) {
      return { stationCodes: [], matchedBy: 'DEFAULT_OUTLET' };
    }

    const activeStations = await this.prisma.kitchenStation.findMany({
      where: { outletId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    });

    const matchedCodes: string[] = [];
    for (const station of activeStations) {
      if (station.itemCategories.some((catId) => validCategories.has(catId))) {
        matchedCodes.push(station.code);
      }
    }

    if (matchedCodes.length > 0) {
      return { stationCodes: matchedCodes, matchedBy: 'CATEGORY' };
    }

    return { stationCodes: [], matchedBy: 'DEFAULT_OUTLET' };
  }

  async getKdsBootstrap(
    outletId: string,
    query: KdsBootstrapQueryDto,
    actor: AuthenticatedUser,
  ): Promise<KdsBootstrapPayload> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.ensureOutletExists(outletId);

    const station = query.stationCode
      ? await this.prisma.kitchenStation.findFirst({
          where: { outletId, code: query.stationCode },
        })
      : null;

    const kots = await this.prisma.kot.findMany({
      where: {
        outletId,
        status: { notIn: [KotStatus.BUMPED, KotStatus.REJECTED] },
        order: {
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.VOIDED] },
        },
      },
      include: kotDetailInclude,
      orderBy: [{ createdAt: 'asc' }],
    });

    const filteredKots = query.stationCode
      ? kots.filter((kot) => {
          if (kot.stationCode === query.stationCode) {
            return true;
          }
          if (!kot.stationCode && station && station.itemCategories.length > 0) {
            const catSet = new Set(station.itemCategories);
            return kot.items.some((item) => item.categoryId && catSet.has(item.categoryId));
          }
          return false;
        })
      : kots;

    const activeKots = filteredKots.map((kot) => toKotResponse(kot));

    return {
      outletId,
      stationCode: query.stationCode ?? null,
      station: station ? toKitchenStationResponse(station) : null,
      activeKots,
      totalActiveCount: activeKots.length,
      bootstrappedAt: new Date(),
    };
  }
}
