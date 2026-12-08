import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { MenuRecordStatus } from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import { PricingService } from '../pricing/pricing.service.js';
import type {
  GetOutletMenuQueryDto,
  OutletResolvedMenuResponseDto,
  UpdateOutletMenuDto,
} from './dto/outlet-menu.dto.js';

@Injectable()
export class OutletMenusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
    private readonly pricingService: PricingService,
    private readonly availabilityService: AvailabilityService,
  ) {}

  async getOutletMenu(
    outletId: string,
    query: GetOutletMenuQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletResolvedMenuResponseDto> {
    const outlet = await this.menuContext.resolveOutletWithAccess(actor, outletId, undefined, meta);

    let channelRecord: { id: string; businessId: string; isActive: boolean } | null = null;
    if (query.channelId) {
      channelRecord = await this.prisma.menuChannel.findUnique({
        where: { id: query.channelId },
        select: { id: true, businessId: true, isActive: true },
      });
      if (!channelRecord || channelRecord.businessId !== outlet.businessId) {
        throw new BadRequestException('Channel does not belong to this outlet business');
      }
    }

    const [
      outletMenu,
      categories,
      items,
      combos,
      businessPrices,
      businessSchedules,
      businessAvailabilities,
      channelItems,
    ] = await Promise.all([
      this.prisma.outletMenu.findUnique({
        where: { outletId },
        include: {
          categories: true,
          items: true,
        },
      }),
      this.prisma.menuCategory.findMany({
        where: {
          businessId: outlet.businessId,
          status: MenuRecordStatus.ACTIVE,
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.menuItem.findMany({
        where: {
          businessId: outlet.businessId,
          status: MenuRecordStatus.ACTIVE,
          category: { status: MenuRecordStatus.ACTIVE },
        },
        include: {
          category: { select: { id: true, status: true } },
          variants: {
            where: { status: MenuRecordStatus.ACTIVE },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          },
          modifierLinks: {
            orderBy: [{ sortOrder: 'asc' }],
            include: {
              modifierGroup: {
                include: {
                  options: {
                    where: { status: MenuRecordStatus.ACTIVE },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                  },
                },
              },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.combo.findMany({
        where: {
          businessId: outlet.businessId,
          status: MenuRecordStatus.ACTIVE,
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.menuPrice.findMany({
        where: { businessId: outlet.businessId, isActive: true },
      }),
      this.prisma.menuSchedule.findMany({
        where: { businessId: outlet.businessId, isActive: true },
      }),
      this.prisma.menuAvailability.findMany({
        where: {
          businessId: outlet.businessId,
          OR: [{ outletId: null }, { outletId }],
        },
      }),
      query.channelId
        ? this.prisma.menuChannelItem.findMany({
            where: { channelId: query.channelId },
          })
        : Promise.resolve([]),
    ]);

    const useBusinessDefault = outletMenu?.useBusinessDefault ?? true;
    const categoryOverrideMap = new Map(
      (outletMenu?.categories ?? []).map((c) => [c.categoryId, c]),
    );
    const itemOverrideMap = new Map((outletMenu?.items ?? []).map((i) => [i.menuItemId, i]));
    const channelItemByMenuItemId = new Map(channelItems.map((ci) => [ci.menuItemId, ci]));

    const includeUnavailable = query.includeUnavailable ?? true;
    const evaluatedAt = query.at ? new Date(query.at) : new Date();

    const mappedCategories = categories
      .map((cat) => {
        const override = categoryOverrideMap.get(cat.id);
        return {
          id: cat.id,
          name: cat.name,
          description: cat.description,
          image: cat.image,
          parentId: cat.parentId,
          sortOrder: override?.sortOrderOverride ?? cat.sortOrder,
          isEnabled: override ? override.isEnabled : useBusinessDefault,
        };
      })
      .filter((cat) => includeUnavailable || cat.isEnabled)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

    const resolvedItems: OutletResolvedMenuResponseDto['items'] = [];
    for (const item of items) {
      const itemOverride = itemOverrideMap.get(item.id);
      const chItem = channelItemByMenuItemId.get(item.id) ?? null;

      const priceRes = await this.pricingService.resolveEffectivePrice({
        businessId: outlet.businessId,
        menuItemId: item.id,
        categoryId: item.categoryId,
        basePrice: item.basePrice,
        taxClassCode: item.taxClassCode,
        variantId: null,
        outletId,
        channelId: query.channelId ?? null,
        at: evaluatedAt,
        timeZone: outlet.timezone,
        preloaded: {
          rules: businessPrices,
          outletCustomPrice: itemOverride?.customPrice ?? null,
          channelItemPrice: chItem?.price ?? null,
          pricingSchedules: businessSchedules,
        },
      });

      const availRes = await this.availabilityService.evaluateItemAvailability({
        item: {
          id: item.id,
          businessId: item.businessId,
          categoryId: item.categoryId,
          status: item.status,
          categoryStatus: item.category.status,
        },
        outletId,
        channelId: query.channelId ?? null,
        at: evaluatedAt,
        timeZone: outlet.timezone,
        preloaded: {
          availabilityRows: businessAvailabilities,
          outletMenu,
          channel: channelRecord,
          channelItem: chItem,
          schedules: businessSchedules,
        },
      });

      const variants: OutletResolvedMenuResponseDto['items'][number]['variants'] = [];
      for (const v of item.variants) {
        const vPrice = await this.pricingService.resolveEffectivePrice({
          businessId: outlet.businessId,
          menuItemId: item.id,
          categoryId: item.categoryId,
          basePrice: item.basePrice,
          taxClassCode: item.taxClassCode,
          variantId: v.id,
          outletId,
          channelId: query.channelId ?? null,
          at: evaluatedAt,
          timeZone: outlet.timezone,
          preloaded: {
            variantPrice: v.price,
            rules: businessPrices,
            outletCustomPrice: itemOverride?.customPrice ?? null,
            channelItemPrice: chItem?.price ?? null,
            pricingSchedules: businessSchedules,
          },
        });
        variants.push({
          id: v.id,
          name: v.name,
          sku: v.sku,
          basePrice: formatDecimalMoney(v.price),
          effectivePrice: vPrice.effectivePrice,
          isAvailable: v.isAvailable && availRes.isAvailable,
        });
      }

      resolvedItems.push({
        id: item.id,
        categoryId: item.categoryId,
        name: item.name,
        description: item.description,
        image: item.image,
        sku: item.sku,
        shortCode: item.shortCode,
        barcode: item.barcode,
        itemType: item.itemType,
        basePrice: formatDecimalMoney(item.basePrice),
        effectivePrice: priceRes.effectivePrice,
        priceSource: priceRes.source,
        isEnabled: itemOverride ? itemOverride.isEnabled : useBusinessDefault,
        isAvailable: availRes.isAvailable,
        availabilityReasonCode: availRes.reasonCode,
        availabilityReasonMessage: availRes.reasonMessage,
        isCustomized: itemOverride?.isCustomized ?? false,
        variants,
        modifierGroups: item.modifierLinks
          .filter((link) => link.modifierGroup.status === MenuRecordStatus.ACTIVE)
          .map((link) => ({
            id: link.modifierGroup.id,
            name: link.modifierGroup.name,
            isMandatory: link.modifierGroup.isMandatory,
            minSelections: link.modifierGroup.minSelections,
            maxSelections: link.modifierGroup.maxSelections,
            options: link.modifierGroup.options.map((o) => ({
              id: o.id,
              name: o.name,
              additionalPrice: formatDecimalMoney(o.additionalPrice),
              maxQuantity: o.maxQuantity,
              isDefault: o.isDefault,
            })),
          })),
      });
    }

    const visibleItems = includeUnavailable
      ? resolvedItems
      : resolvedItems.filter((i) => i.isEnabled && i.isAvailable);

    return {
      outletId,
      businessId: outlet.businessId,
      timezone: outlet.timezone,
      useBusinessDefault,
      lastPublishedVersionId: outletMenu?.lastPublishedVersionId ?? null,
      lastPublishedAt: outletMenu?.lastPublishedAt ?? null,
      evaluatedAt,
      categories: mappedCategories,
      items: visibleItems,
      combos: combos.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        image: c.image,
        comboPrice: formatDecimalMoney(c.comboPrice),
      })),
    };
  }

  async updateOutletMenu(
    outletId: string,
    dto: UpdateOutletMenuDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletResolvedMenuResponseDto> {
    const outlet = await this.menuContext.resolveOutletWithAccess(actor, outletId, undefined, meta);

    if (dto.categories && dto.categories.length > 0) {
      const catIds = [...new Set(dto.categories.map((c) => c.categoryId))];
      const cats = await this.prisma.menuCategory.findMany({
        where: { id: { in: catIds }, businessId: outlet.businessId },
        select: { id: true },
      });
      if (cats.length !== catIds.length) {
        throw new BadRequestException(
          'One or more categories do not exist or belong to a different business',
        );
      }
    }

    if (dto.items && dto.items.length > 0) {
      const itemIds = [...new Set(dto.items.map((i) => i.menuItemId))];
      const existingItems = await this.prisma.menuItem.findMany({
        where: { id: { in: itemIds }, businessId: outlet.businessId },
        select: { id: true },
      });
      if (existingItems.length !== itemIds.length) {
        throw new BadRequestException(
          'One or more menu items do not exist or belong to a different business',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const outletMenu = await tx.outletMenu.upsert({
        where: { outletId },
        create: {
          businessId: outlet.businessId,
          outletId,
          name: dto.name ?? null,
          useBusinessDefault: dto.useBusinessDefault ?? true,
        },
        update: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.useBusinessDefault !== undefined
            ? { useBusinessDefault: dto.useBusinessDefault }
            : {}),
        },
      });

      if (dto.categories) {
        for (const cat of dto.categories) {
          await tx.outletMenuCategory.upsert({
            where: {
              outletMenuId_categoryId: {
                outletMenuId: outletMenu.id,
                categoryId: cat.categoryId,
              },
            },
            create: {
              outletMenuId: outletMenu.id,
              categoryId: cat.categoryId,
              isEnabled: cat.isEnabled ?? true,
              sortOrderOverride: cat.sortOrderOverride ?? null,
            },
            update: {
              ...(cat.isEnabled !== undefined ? { isEnabled: cat.isEnabled } : {}),
              ...(cat.sortOrderOverride !== undefined
                ? { sortOrderOverride: cat.sortOrderOverride }
                : {}),
            },
          });
        }
      }

      if (dto.items) {
        for (const item of dto.items) {
          const customPrice =
            item.customPrice !== undefined
              ? item.customPrice !== null
                ? parseNonNegativeDecimal(item.customPrice, 'customPrice')
                : null
              : undefined;

          await tx.outletMenuItem.upsert({
            where: {
              outletId_menuItemId: {
                outletId,
                menuItemId: item.menuItemId,
              },
            },
            create: {
              outletMenuId: outletMenu.id,
              outletId,
              menuItemId: item.menuItemId,
              isEnabled: item.isEnabled ?? true,
              isAvailable: item.isAvailable ?? true,
              customPrice: customPrice ?? null,
              isCustomized: item.isCustomized ?? true,
            },
            update: {
              ...(item.isEnabled !== undefined ? { isEnabled: item.isEnabled } : {}),
              ...(item.isAvailable !== undefined ? { isAvailable: item.isAvailable } : {}),
              ...(customPrice !== undefined ? { customPrice } : {}),
              isCustomized: item.isCustomized ?? true,
            },
          });
        }
      }
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'MENU.OUTLET_MENU_UPDATED',
      targetType: 'OUTLET_MENU',
      targetId: outletId,
      metadata: {
        categoryOverrideCount: dto.categories?.length ?? 0,
        itemOverrideCount: dto.items?.length ?? 0,
      },
      meta,
    });

    return this.getOutletMenu(outletId, {}, actor, meta);
  }
}
