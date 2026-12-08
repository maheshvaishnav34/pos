import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuScheduleType,
  type MenuPrice,
  type MenuSchedule,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import {
  TAX_CLASS_PROVIDER_PORT,
  type TaxClassProviderPort,
} from '../interfaces/menu-extensions.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { isScheduleActiveAt } from '../schedules/schedules.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from './decimal-money.util.js';
import type {
  ItemPricingOverviewResponseDto,
  MenuPriceRuleResponseDto,
  PriceResolutionSource,
  ResolveItemPriceQueryDto,
  ResolvedItemPriceResponseDto,
  UpsertMenuPriceDto,
} from './dto/pricing.dto.js';

function toPriceRuleResponse(rule: MenuPrice): MenuPriceRuleResponseDto {
  return {
    id: rule.id,
    businessId: rule.businessId,
    menuItemId: rule.menuItemId,
    variantId: rule.variantId,
    outletId: rule.outletId,
    channelId: rule.channelId,
    price: formatDecimalMoney(rule.price),
    effectiveFrom: rule.effectiveFrom,
    effectiveTo: rule.effectiveTo,
    isActive: rule.isActive,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  };
}

function isWithinDateRange(from: Date | null, to: Date | null, at: Date): boolean {
  if (from && at.getTime() < from.getTime()) {
    return false;
  }
  if (to && at.getTime() > to.getTime()) {
    return false;
  }
  return true;
}

@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
    @Inject(TAX_CLASS_PROVIDER_PORT)
    private readonly taxClassProvider: TaxClassProviderPort,
  ) {}

  async createOrUpdatePriceRule(
    dto: UpsertMenuPriceDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
    paramMenuItemId?: string,
  ): Promise<MenuPriceRuleResponseDto> {
    const menuItemId = paramMenuItemId ?? dto.menuItemId;
    if (!menuItemId) {
      throw new BadRequestException('menuItemId is required');
    }

    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      select: { id: true, businessId: true },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    const outletId = dto.outletId ?? null;
    if (outletId) {
      await this.menuContext.resolveOutletWithAccess(actor, outletId, item.businessId, meta);
    } else {
      await this.menuContext.assertBusinessAccess(actor, item.businessId, true, meta);
    }

    const variantId = dto.variantId ?? null;
    if (variantId) {
      const variant = await this.prisma.menuItemVariant.findUnique({
        where: { id: variantId },
        select: { id: true, menuItemId: true, businessId: true },
      });
      if (!variant || variant.businessId !== item.businessId || variant.menuItemId !== menuItemId) {
        throw new BadRequestException('Variant does not belong to the specified menu item');
      }
    }

    const channelId = dto.channelId ?? null;
    if (channelId) {
      const channel = await this.prisma.menuChannel.findUnique({
        where: { id: channelId },
        select: { id: true, businessId: true },
      });
      if (!channel || channel.businessId !== item.businessId) {
        throw new BadRequestException('Channel does not belong to the item business');
      }
    }

    const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : null;
    const effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (effectiveFrom && effectiveTo && effectiveFrom.getTime() > effectiveTo.getTime()) {
      throw new BadRequestException('effectiveFrom must be earlier than or equal to effectiveTo');
    }

    const priceDecimal = parseNonNegativeDecimal(dto.price, 'price');
    const isActive = dto.isActive ?? true;

    const existingRule = await this.prisma.menuPrice.findFirst({
      where: {
        businessId: item.businessId,
        menuItemId,
        variantId,
        outletId,
        channelId,
      },
      orderBy: [{ updatedAt: 'desc' }],
    });

    const saved = existingRule
      ? await this.prisma.menuPrice.update({
          where: { id: existingRule.id },
          data: {
            price: priceDecimal,
            effectiveFrom,
            effectiveTo,
            isActive,
          },
        })
      : await this.prisma.menuPrice.create({
          data: {
            businessId: item.businessId,
            menuItemId,
            variantId,
            outletId,
            channelId,
            price: priceDecimal,
            effectiveFrom,
            effectiveTo,
            isActive,
          },
        });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: item.businessId,
      outletId,
      action: existingRule ? 'MENU.PRICE_RULE_UPDATED' : 'MENU.PRICE_RULE_CREATED',
      targetType: 'MENU_PRICE',
      targetId: saved.id,
      metadata: {
        menuItemId,
        variantId,
        channelId,
        price: formatDecimalMoney(saved.price),
      },
      meta,
    });

    return toPriceRuleResponse(saved);
  }

  async deletePriceRule(
    priceId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.menuPrice.findUnique({ where: { id: priceId } });
    if (!existing) {
      throw new NotFoundException('Menu price rule not found');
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

    await this.prisma.menuPrice.delete({ where: { id: priceId } });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'MENU.PRICE_RULE_DELETED',
      targetType: 'MENU_PRICE',
      targetId: priceId,
      metadata: { menuItemId: existing.menuItemId },
      meta,
    });

    return { deleted: true, id: priceId };
  }

  async getItemPrices(
    menuItemId: string,
    query: ResolveItemPriceQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ItemPricingOverviewResponseDto> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      select: {
        id: true,
        businessId: true,
        categoryId: true,
        basePrice: true,
        taxClassCode: true,
      },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    let outletTimezone = 'UTC';
    if (query.outletId) {
      const outlet = await this.menuContext.resolveOutletWithAccess(
        actor,
        query.outletId,
        item.businessId,
        meta,
      );
      outletTimezone = outlet.timezone;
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

    const priceRules = await this.prisma.menuPrice.findMany({
      where: {
        menuItemId,
        ...(query.outletId && !actor.isSuperAdmin
          ? { OR: [{ outletId: null }, { outletId: query.outletId }] }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const atDate = query.at ? new Date(query.at) : new Date();
    const resolvedPrice = await this.resolveEffectivePrice({
      businessId: item.businessId,
      menuItemId: item.id,
      categoryId: item.categoryId,
      basePrice: item.basePrice,
      taxClassCode: item.taxClassCode,
      variantId: query.variantId ?? null,
      outletId: query.outletId ?? null,
      channelId: query.channelId ?? null,
      at: atDate,
      timeZone: outletTimezone,
    });

    return {
      menuItemId: item.id,
      basePrice: formatDecimalMoney(item.basePrice),
      taxClassCode: item.taxClassCode,
      resolvedPrice,
      priceRules: priceRules.map(toPriceRuleResponse),
    };
  }

  async resolveEffectivePrice(input: {
    businessId: string;
    menuItemId: string;
    categoryId: string;
    basePrice: Prisma.Decimal;
    taxClassCode: string | null;
    variantId: string | null;
    outletId: string | null;
    channelId: string | null;
    at: Date;
    timeZone: string;
    preloaded?: {
      variantPrice?: Prisma.Decimal | null;
      rules?: MenuPrice[];
      outletCustomPrice?: Prisma.Decimal | null;
      channelItemPrice?: Prisma.Decimal | null;
      pricingSchedules?: MenuSchedule[];
    };
  }): Promise<ResolvedItemPriceResponseDto> {
    let variantPrice: Prisma.Decimal | null = null;
    if (input.variantId) {
      if (input.preloaded?.variantPrice !== undefined) {
        variantPrice = input.preloaded.variantPrice;
      } else {
        const variant = await this.prisma.menuItemVariant.findUnique({
          where: { id: input.variantId },
          select: { id: true, menuItemId: true, price: true },
        });
        if (!variant || variant.menuItemId !== input.menuItemId) {
          throw new BadRequestException('Variant does not belong to this menu item');
        }
        variantPrice = variant.price;
      }
    }

    const [rules, outletItem, channelItem, pricingSchedules, taxClass] = await Promise.all([
      input.preloaded?.rules !== undefined
        ? Promise.resolve(
            input.preloaded.rules.filter((r) => r.menuItemId === input.menuItemId && r.isActive),
          )
        : this.prisma.menuPrice.findMany({
            where: {
              businessId: input.businessId,
              menuItemId: input.menuItemId,
              isActive: true,
            },
          }),
      input.preloaded?.outletCustomPrice !== undefined
        ? Promise.resolve(
            input.preloaded.outletCustomPrice !== null
              ? { customPrice: input.preloaded.outletCustomPrice }
              : null,
          )
        : input.outletId
          ? this.prisma.outletMenuItem.findUnique({
              where: {
                outletId_menuItemId: {
                  outletId: input.outletId,
                  menuItemId: input.menuItemId,
                },
              },
              select: { customPrice: true },
            })
          : Promise.resolve(null),
      input.preloaded?.channelItemPrice !== undefined
        ? Promise.resolve(
            input.preloaded.channelItemPrice !== null
              ? { price: input.preloaded.channelItemPrice }
              : null,
          )
        : input.channelId
          ? this.prisma.menuChannelItem.findUnique({
              where: {
                channelId_menuItemId: {
                  channelId: input.channelId,
                  menuItemId: input.menuItemId,
                },
              },
              select: { price: true },
            })
          : Promise.resolve(null),
      input.preloaded?.pricingSchedules !== undefined
        ? Promise.resolve(
            input.preloaded.pricingSchedules.filter(
              (s) =>
                s.scheduleType === MenuScheduleType.PRICING &&
                s.isActive &&
                (s.menuItemId === input.menuItemId ||
                  s.categoryId === input.categoryId ||
                  (s.menuItemId === null && s.categoryId === null)),
            ),
          )
        : this.prisma.menuSchedule.findMany({
            where: {
              businessId: input.businessId,
              scheduleType: MenuScheduleType.PRICING,
              isActive: true,
              OR: [
                { menuItemId: input.menuItemId },
                { categoryId: input.categoryId },
                { menuItemId: null, categoryId: null },
              ],
            },
          }),
      this.taxClassProvider.resolveTaxMetadata(
        input.businessId,
        input.outletId,
        input.taxClassCode,
      ),
    ]);

    const activeRules = rules.filter((r) =>
      isWithinDateRange(r.effectiveFrom, r.effectiveTo, input.at),
    );

    const pickRule = (
      matchOutletId: string | null,
      matchChannelId: string | null,
    ): MenuPrice | undefined => {
      if (input.variantId) {
        const exactVariant = activeRules.find(
          (r) =>
            r.outletId === matchOutletId &&
            r.channelId === matchChannelId &&
            r.variantId === input.variantId,
        );
        if (exactVariant) {
          return exactVariant;
        }
      }
      return activeRules.find(
        (r) =>
          r.outletId === matchOutletId && r.channelId === matchChannelId && r.variantId === null,
      );
    };

    const pickActiveSchedule = (scopeOutletId: string | null): MenuSchedule | undefined => {
      const candidates = pricingSchedules.filter(
        (s) =>
          s.outletId === scopeOutletId &&
          s.overridePrice !== null &&
          isScheduleActiveAt(s, input.at, input.timeZone),
      );
      return (
        candidates.find((s) => s.menuItemId === input.menuItemId) ??
        candidates.find((s) => s.categoryId === input.categoryId) ??
        candidates.find((s) => s.menuItemId === null && s.categoryId === null)
      );
    };

    let selectedPrice: Prisma.Decimal | null = null;
    let source: PriceResolutionSource = 'BUSINESS_DEFAULT';
    let appliedScheduleName: string | null = null;

    if (input.outletId && input.channelId) {
      const outletChannelRule = pickRule(input.outletId, input.channelId);
      if (outletChannelRule) {
        selectedPrice = outletChannelRule.price;
        source = 'OUTLET_CHANNEL';
      }
    }

    if (!selectedPrice && input.outletId) {
      const outletSchedule = pickActiveSchedule(input.outletId);
      if (outletSchedule?.overridePrice) {
        selectedPrice = outletSchedule.overridePrice;
        source = 'OUTLET_SCHEDULE';
        appliedScheduleName = outletSchedule.name;
      }
    }

    if (!selectedPrice && input.outletId) {
      const outletRule = pickRule(input.outletId, null);
      if (outletRule) {
        selectedPrice = outletRule.price;
        source = 'OUTLET_PRICE';
      } else if (
        !input.variantId &&
        outletItem?.customPrice !== null &&
        outletItem?.customPrice !== undefined
      ) {
        selectedPrice = outletItem.customPrice;
        source = 'OUTLET_CUSTOM_PRICE';
      }
    }

    if (!selectedPrice && input.channelId) {
      const channelRule = pickRule(null, input.channelId);
      if (channelRule) {
        selectedPrice = channelRule.price;
        source = 'CHANNEL_PRICE';
      } else if (
        !input.variantId &&
        channelItem?.price !== null &&
        channelItem?.price !== undefined
      ) {
        selectedPrice = channelItem.price;
        source = 'CHANNEL_ITEM_PRICE';
      }
    }

    if (!selectedPrice) {
      const businessSchedule = pickActiveSchedule(null);
      if (businessSchedule?.overridePrice) {
        selectedPrice = businessSchedule.overridePrice;
        source = 'BUSINESS_SCHEDULE';
        appliedScheduleName = businessSchedule.name;
      }
    }

    if (!selectedPrice) {
      const businessRule = pickRule(null, null);
      if (businessRule) {
        selectedPrice = businessRule.price;
        source = 'BUSINESS_PRICE_RULE';
      }
    }

    if (!selectedPrice) {
      if (variantPrice) {
        selectedPrice = variantPrice;
        source = 'VARIANT_DEFAULT';
      } else {
        selectedPrice = input.basePrice;
        source = 'BUSINESS_DEFAULT';
      }
    }

    return {
      menuItemId: input.menuItemId,
      variantId: input.variantId,
      outletId: input.outletId,
      channelId: input.channelId,
      effectivePrice: formatDecimalMoney(selectedPrice),
      source,
      appliedScheduleName,
      evaluatedAt: input.at,
      evaluatedTimezone: input.timeZone,
      taxClass,
    };
  }
}
