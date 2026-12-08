import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuRecordStatus,
  MenuScheduleType,
  MenuStockStatus,
  type MenuAvailability,
  type MenuSchedule,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import {
  INVENTORY_AVAILABILITY_PORT,
  type InventoryAvailabilityPort,
} from '../interfaces/menu-extensions.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { isScheduleActiveAt } from '../schedules/schedules.service.js';
import type {
  AvailabilityReasonCode,
  CheckItemAvailabilityQueryDto,
  ItemAvailabilityEvaluationResponseDto,
  MenuAvailabilityStateDto,
  UpdateItemAvailabilityDto,
} from './dto/availability.dto.js';

function toAvailabilityStateDto(record: MenuAvailability): MenuAvailabilityStateDto {
  return {
    id: record.id,
    businessId: record.businessId,
    outletId: record.outletId,
    menuItemId: record.menuItemId,
    isManuallyEnabled: record.isManuallyEnabled,
    stockStatus: record.stockStatus,
    unavailableReason: record.unavailableReason,
    updatedAt: record.updatedAt,
  };
}

function unavailableResult(input: {
  menuItemId: string;
  outletId: string | null;
  channelId: string | null;
  reasonCode: AvailabilityReasonCode;
  reasonMessage: string;
  evaluatedAt: Date;
  evaluatedTimezone: string;
  businessOverride: MenuAvailabilityStateDto | null;
  outletOverride: MenuAvailabilityStateDto | null;
  inventoryHook: {
    available: boolean;
    stockStatus: string;
    source: string;
    note?: string;
  };
}): ItemAvailabilityEvaluationResponseDto {
  return {
    menuItemId: input.menuItemId,
    outletId: input.outletId,
    channelId: input.channelId,
    isAvailable: false,
    reasonCode: input.reasonCode,
    reasonMessage: input.reasonMessage,
    evaluatedAt: input.evaluatedAt,
    evaluatedTimezone: input.evaluatedTimezone,
    businessOverride: input.businessOverride,
    outletOverride: input.outletOverride,
    inventoryHook: input.inventoryHook,
  };
}

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
    @Inject(INVENTORY_AVAILABILITY_PORT)
    private readonly inventoryAvailability: InventoryAvailabilityPort,
  ) {}

  async updateItemAvailability(
    menuItemId: string,
    dto: UpdateItemAvailabilityDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ItemAvailabilityEvaluationResponseDto> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      include: {
        category: { select: { id: true, status: true } },
      },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    const outletId = dto.outletId ?? null;
    let timeZone = 'UTC';
    if (outletId) {
      const outlet = await this.menuContext.resolveOutletWithAccess(
        actor,
        outletId,
        item.businessId,
        meta,
      );
      timeZone = outlet.timezone;
    } else {
      await this.menuContext.assertBusinessAccess(actor, item.businessId, true, meta);
    }

    const existing = await this.prisma.menuAvailability.findFirst({
      where: {
        businessId: item.businessId,
        outletId,
        menuItemId,
      },
    });

    const nextEnabled = dto.isManuallyEnabled ?? existing?.isManuallyEnabled ?? true;
    const nextStock = dto.stockStatus ?? existing?.stockStatus ?? MenuStockStatus.IN_STOCK;
    const nextReason =
      dto.unavailableReason !== undefined
        ? dto.unavailableReason
        : (existing?.unavailableReason ?? null);

    if (existing) {
      await this.prisma.menuAvailability.update({
        where: { id: existing.id },
        data: {
          isManuallyEnabled: nextEnabled,
          stockStatus: nextStock,
          unavailableReason: nextReason,
          updatedById: actor.id,
        },
      });
    } else {
      await this.prisma.menuAvailability.create({
        data: {
          businessId: item.businessId,
          outletId,
          menuItemId,
          isManuallyEnabled: nextEnabled,
          stockStatus: nextStock,
          unavailableReason: nextReason,
          updatedById: actor.id,
        },
      });
    }

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: item.businessId,
      outletId,
      action: 'MENU.ITEM_AVAILABILITY_UPDATED',
      targetType: 'MENU_ITEM',
      targetId: menuItemId,
      metadata: {
        isManuallyEnabled: nextEnabled,
        stockStatus: nextStock,
        unavailableReason: nextReason,
      },
      meta,
    });

    return this.evaluateItemAvailability({
      item: {
        id: item.id,
        businessId: item.businessId,
        categoryId: item.categoryId,
        status: item.status,
        categoryStatus: item.category.status,
      },
      outletId,
      channelId: null,
      at: new Date(),
      timeZone,
    });
  }

  async getItemAvailability(
    menuItemId: string,
    query: CheckItemAvailabilityQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ItemAvailabilityEvaluationResponseDto> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      include: {
        category: { select: { id: true, status: true } },
      },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    let timeZone = 'UTC';
    if (query.outletId) {
      const outlet = await this.menuContext.resolveOutletWithAccess(
        actor,
        query.outletId,
        item.businessId,
        meta,
      );
      timeZone = outlet.timezone;
    } else {
      await this.menuContext.assertBusinessAccess(actor, item.businessId, false, meta);
    }

    if (query.channelId) {
      const channel = await this.prisma.menuChannel.findUnique({
        where: { id: query.channelId },
        select: { id: true, businessId: true },
      });
      if (!channel || channel.businessId !== item.businessId) {
        throw new BadRequestException('Channel does not belong to the item business');
      }
    }

    const at = query.at ? new Date(query.at) : new Date();
    return this.evaluateItemAvailability({
      item: {
        id: item.id,
        businessId: item.businessId,
        categoryId: item.categoryId,
        status: item.status,
        categoryStatus: item.category.status,
      },
      outletId: query.outletId ?? null,
      channelId: query.channelId ?? null,
      at,
      timeZone,
    });
  }

  async evaluateItemAvailability(input: {
    item: {
      id: string;
      businessId: string;
      categoryId: string;
      status: MenuRecordStatus;
      categoryStatus: MenuRecordStatus;
    };
    outletId: string | null;
    channelId: string | null;
    at: Date;
    timeZone: string;
    preloaded?: {
      availabilityRows?: MenuAvailability[];
      outletMenu?: {
        useBusinessDefault: boolean;
        categories: Array<{ categoryId: string; isEnabled: boolean }>;
        items: Array<{ menuItemId: string; isEnabled: boolean; isAvailable: boolean }>;
      } | null;
      channel?: { id: string; isActive: boolean } | null;
      channelItem?: { menuItemId: string; isEnabled: boolean; isAvailable: boolean } | null;
      schedules?: MenuSchedule[];
    };
  }): Promise<ItemAvailabilityEvaluationResponseDto> {
    const { item, outletId, channelId, at, timeZone, preloaded } = input;

    const [availabilityRows, outletMenu, channel, channelItem, schedules, inventoryHook] =
      await Promise.all([
        preloaded?.availabilityRows !== undefined
          ? Promise.resolve(preloaded.availabilityRows.filter((r) => r.menuItemId === item.id))
          : this.prisma.menuAvailability.findMany({
              where: {
                businessId: item.businessId,
                menuItemId: item.id,
                OR: [{ outletId: null }, ...(outletId ? [{ outletId }] : [])],
              },
            }),
        preloaded && preloaded.outletMenu !== undefined
          ? Promise.resolve(preloaded.outletMenu)
          : outletId
            ? this.prisma.outletMenu.findUnique({
                where: { outletId },
                include: {
                  categories: { where: { categoryId: item.categoryId } },
                  items: { where: { menuItemId: item.id } },
                },
              })
            : Promise.resolve(null),
        preloaded && preloaded.channel !== undefined
          ? Promise.resolve(preloaded.channel)
          : channelId
            ? this.prisma.menuChannel.findUnique({
                where: { id: channelId },
              })
            : Promise.resolve(null),
        preloaded && preloaded.channelItem !== undefined
          ? Promise.resolve(preloaded.channelItem)
          : channelId
            ? this.prisma.menuChannelItem.findUnique({
                where: {
                  channelId_menuItemId: {
                    channelId,
                    menuItemId: item.id,
                  },
                },
              })
            : Promise.resolve(null),
        preloaded?.schedules !== undefined
          ? Promise.resolve(
              preloaded.schedules.filter(
                (s) =>
                  s.scheduleType === MenuScheduleType.AVAILABILITY &&
                  s.isActive &&
                  (s.menuItemId === item.id ||
                    s.categoryId === item.categoryId ||
                    (s.menuItemId === null && s.categoryId === null)),
              ),
            )
          : this.prisma.menuSchedule.findMany({
              where: {
                businessId: item.businessId,
                scheduleType: MenuScheduleType.AVAILABILITY,
                isActive: true,
                OR: [
                  { menuItemId: item.id },
                  { categoryId: item.categoryId },
                  { menuItemId: null, categoryId: null },
                ],
              },
            }),
        this.inventoryAvailability.checkItemAvailability(item.businessId, outletId, item.id),
      ]);

    const businessRow = availabilityRows.find((r) => r.outletId === null) ?? null;
    const outletRow = outletId
      ? (availabilityRows.find((r) => r.outletId === outletId) ?? null)
      : null;

    const businessOverride = businessRow ? toAvailabilityStateDto(businessRow) : null;
    const outletOverride = outletRow ? toAvailabilityStateDto(outletRow) : null;

    const fail = (
      reasonCode: AvailabilityReasonCode,
      reasonMessage: string,
    ): ItemAvailabilityEvaluationResponseDto =>
      unavailableResult({
        menuItemId: item.id,
        outletId,
        channelId,
        reasonCode,
        reasonMessage,
        evaluatedAt: at,
        evaluatedTimezone: timeZone,
        businessOverride,
        outletOverride,
        inventoryHook,
      });

    if (item.categoryStatus !== MenuRecordStatus.ACTIVE) {
      return fail('CATEGORY_INACTIVE', 'Parent menu category is not active');
    }
    if (item.status !== MenuRecordStatus.ACTIVE) {
      return fail('ITEM_INACTIVE', `Menu item status is ${item.status}`);
    }

    if (outletId && outletMenu) {
      const catEntry = outletMenu.categories.find((c) => c.categoryId === item.categoryId);
      if (catEntry && !catEntry.isEnabled) {
        return fail('OUTLET_CATEGORY_DISABLED', 'Category is disabled at this outlet');
      }

      const itemEntry = outletMenu.items.find((i) => i.menuItemId === item.id);
      if (!outletMenu.useBusinessDefault && !itemEntry) {
        return fail('NOT_IN_OUTLET_MENU', 'Item is not included in this outlet menu');
      }
      if (itemEntry) {
        if (!itemEntry.isEnabled) {
          return fail('OUTLET_MENU_DISABLED', 'Item is disabled in this outlet menu');
        }
        if (!itemEntry.isAvailable) {
          return fail('OUTLET_MENU_UNAVAILABLE', 'Item is marked unavailable in this outlet menu');
        }
      }
    }

    if (channelId) {
      if (!channel || !channel.isActive) {
        return fail('CHANNEL_INACTIVE', 'Menu channel is inactive');
      }
      if (channelItem) {
        if (!channelItem.isEnabled || !channelItem.isAvailable) {
          return fail('CHANNEL_UNAVAILABLE', 'Item is disabled or unavailable for this channel');
        }
      }
    }

    if (businessRow) {
      if (!businessRow.isManuallyEnabled) {
        return fail(
          'BUSINESS_MANUAL_OFF',
          businessRow.unavailableReason ?? 'Item is manually disabled at business level',
        );
      }
      if (businessRow.stockStatus === MenuStockStatus.SOLD_OUT) {
        return fail(
          'BUSINESS_SOLD_OUT',
          businessRow.unavailableReason ?? 'Item is marked SOLD_OUT at business level',
        );
      }
    }

    if (outletRow) {
      if (!outletRow.isManuallyEnabled) {
        return fail(
          'OUTLET_MANUAL_OFF',
          outletRow.unavailableReason ?? 'Item is manually disabled at this outlet',
        );
      }
      if (outletRow.stockStatus === MenuStockStatus.SOLD_OUT) {
        return fail(
          'OUTLET_SOLD_OUT',
          outletRow.unavailableReason ?? 'Item is marked SOLD_OUT at this outlet',
        );
      }
    }

    if (!inventoryHook.available || inventoryHook.stockStatus === 'SOLD_OUT') {
      return fail(
        'INVENTORY_SOLD_OUT',
        inventoryHook.note ?? 'Inventory module reported item is out of stock',
      );
    }

    const applicableSchedules = selectEffectiveAvailabilitySchedules(
      schedules,
      item.id,
      item.categoryId,
      outletId,
    );

    if (applicableSchedules.length > 0) {
      const matchesAnyWindow = applicableSchedules.some((s) => isScheduleActiveAt(s, at, timeZone));
      if (!matchesAnyWindow) {
        return fail(
          'OUTSIDE_SCHEDULE_WINDOW',
          `Item is outside active availability schedule(s) in timezone ${timeZone}`,
        );
      }
    }

    return {
      menuItemId: item.id,
      outletId,
      channelId,
      isAvailable: true,
      reasonCode: 'AVAILABLE',
      reasonMessage: null,
      evaluatedAt: at,
      evaluatedTimezone: timeZone,
      businessOverride,
      outletOverride,
      inventoryHook,
    };
  }
}

export function selectEffectiveAvailabilitySchedules(
  schedules: MenuSchedule[],
  menuItemId: string,
  categoryId: string,
  outletId: string | null,
): MenuSchedule[] {
  const active = schedules.filter(
    (s) => s.isActive && s.scheduleType === MenuScheduleType.AVAILABILITY,
  );

  const tiers: Array<MenuSchedule[]> = [];
  if (outletId) {
    tiers.push(active.filter((s) => s.outletId === outletId && s.menuItemId === menuItemId));
    tiers.push(
      active.filter(
        (s) => s.outletId === outletId && s.menuItemId === null && s.categoryId === categoryId,
      ),
    );
  }

  tiers.push(active.filter((s) => s.outletId === null && s.menuItemId === menuItemId));
  tiers.push(
    active.filter(
      (s) => s.outletId === null && s.menuItemId === null && s.categoryId === categoryId,
    ),
  );

  if (outletId) {
    tiers.push(
      active.filter(
        (s) => s.outletId === outletId && s.menuItemId === null && s.categoryId === null,
      ),
    );
  }
  tiers.push(
    active.filter((s) => s.outletId === null && s.menuItemId === null && s.categoryId === null),
  );

  for (const tier of tiers) {
    if (tier.length > 0) {
      return tier;
    }
  }
  return [];
}
