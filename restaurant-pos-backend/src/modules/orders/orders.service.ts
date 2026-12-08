import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  DiscountType,
  KotStatus,
  MenuRecordStatus,
  MenuStockStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  Prisma,
  TableStatus,
  TaxMode,
  UserStatus,
} from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { CouponValidationService } from '../customers/coupons/coupon-validation.service.js';
import { LoyaltyService } from '../customers/loyalty/loyalty.service.js';
import { StockDeductionService } from '../inventory/stock/stock-deduction.service.js';
import { DayEndService } from '../reports/day-end/day-end.service.js';
import { formatDecimalMoney } from '../menu/pricing/decimal-money.util.js';
import { PricingService } from '../menu/pricing/pricing.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { AddOrderItemDto, OrderItemModifierInputDto } from './dto/add-order-item.dto.js';
import type { ApplyDiscountDto } from './dto/apply-discount.dto.js';
import type { CancelOrderDto, CompleteOrderDto, VoidOrderDto } from './dto/cancel-order.dto.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import {
  orderDetailInclude,
  toOrderResponse,
  type OrderResponseDto,
} from './dto/order-response.dto.js';
import type { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import type { ListOrdersQueryDto, UpdateOrderDto } from './dto/update-order.dto.js';
import {
  ORDER_EVENT_PUBLISHER_PORT,
  type OrderEventPublisherPort,
} from './interfaces/order-events.interface.js';
import type { PaginatedOrdersResult } from './interfaces/order.interface.js';
import type {
  ConfiguredTaxRuleInput,
  OutletTaxAndPricingSettings,
} from './interfaces/tax-calculation.interface.js';
import { DiscountEngineService } from './pricing/discount-engine.service.js';
import { TaxEngineService } from './pricing/tax-engine.service.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100');

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.DRAFT,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.SERVED,
];

const CART_EDITABLE_ORDER_STATUSES: OrderStatus[] = [OrderStatus.DRAFT, OrderStatus.CONFIRMED];

const CANCELLABLE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.DRAFT,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
];

const CANCELLABLE_KOT_STATUSES: KotStatus[] = [
  KotStatus.PENDING,
  KotStatus.SENT,
  KotStatus.ACCEPTED,
  KotStatus.PREPARING,
];

type DbExecutor = PrismaService | Prisma.TransactionClient;

interface OutletContextRecord {
  id: string;
  businessId: string;
  timezone: string | null;
  settings: {
    timezone: string;
    operationalStatus: OutletOperationalStatus;
    preferences: Prisma.JsonValue | null;
  } | null;
}

interface ResolvedOrderItemSnapshot {
  menuItemId: string;
  variantId: string | null;
  categoryId: string;
  name: string;
  variantName: string | null;
  sku: string | null;
  taxClassCode: string | null;
  unitPrice: Prisma.Decimal;
  modifiers: Array<{
    modifierGroupId: string;
    modifierOptionId: string;
    name: string;
    additionalPrice: Prisma.Decimal;
    quantity: number;
  }>;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly pricingService: PricingService,
    private readonly taxEngine: TaxEngineService,
    private readonly discountEngine: DiscountEngineService,
    @Inject(ORDER_EVENT_PUBLISHER_PORT)
    private readonly eventPublisher: OrderEventPublisherPort,
    @Optional()
    private readonly stockDeductionService?: StockDeductionService,
    @Optional()
    private readonly loyaltyService?: LoyaltyService,
    @Optional()
    private readonly couponValidationService?: CouponValidationService,
    @Optional()
    private readonly dayEndService?: DayEndService,
  ) {}

  private async getOutletContext(db: DbExecutor, outletId: string): Promise<OutletContextRecord> {
    const outlet = await db.outlet.findUnique({
      where: { id: outletId },
      select: {
        id: true,
        businessId: true,
        timezone: true,
        settings: {
          select: {
            timezone: true,
            operationalStatus: true,
            preferences: true,
          },
        },
      },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }
    return outlet;
  }

  private async getOrderOrThrow(db: DbExecutor, orderId: string) {
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  private async getOrderInOutletOrThrow(db: DbExecutor, outletId: string, orderId: string) {
    const order = await db.order.findFirst({
      where: { id: orderId, outletId },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found in this outlet');
    }
    return order;
  }

  private async verifyStaffAssignment(
    db: DbExecutor,
    outletId: string,
    businessId: string,
    userId: string,
    label: string,
  ): Promise<void> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        outletAccesses: { where: { outletId, isActive: true }, select: { id: true } },
        businessUsers: { where: { businessId, isActive: true }, select: { id: true } },
      },
    });
    if (!user) {
      throw new NotFoundException(`${label} user not found`);
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(`${label} user must be ACTIVE`);
    }
    if (user.outletAccesses.length === 0 && user.businessUsers.length === 0) {
      throw new BadRequestException(`${label} must belong to this outlet or business`);
    }
  }

  private async resolveTableForOrder(
    db: DbExecutor,
    outletId: string,
    tableId: string,
  ): Promise<{ id: string; sectionId: string; status: TableStatus; tableNumber: string }> {
    const table = await db.table.findFirst({
      where: { id: tableId, outletId },
      select: {
        id: true,
        sectionId: true,
        status: true,
        isActive: true,
        tableNumber: true,
      },
    });
    if (!table) {
      throw new NotFoundException('Table not found in this outlet');
    }
    if (!table.isActive || table.status === TableStatus.INACTIVE) {
      throw new ConflictException('Cannot assign an inactive table to an order');
    }
    return table;
  }

  private async resolveSectionForOrder(
    db: DbExecutor,
    outletId: string,
    sectionId: string,
  ): Promise<void> {
    const section = await db.floorSection.findFirst({
      where: { id: sectionId, outletId },
      select: { id: true, isActive: true },
    });
    if (!section) {
      throw new NotFoundException('Floor section not found in this outlet');
    }
    if (!section.isActive) {
      throw new ConflictException('Cannot assign an inactive floor section to an order');
    }
  }

  private async resolveChannelForOrder(
    db: DbExecutor,
    businessId: string,
    channelId: string,
  ): Promise<void> {
    const channel = await db.menuChannel.findFirst({
      where: { id: channelId, businessId },
      select: { id: true, isActive: true },
    });
    if (!channel) {
      throw new NotFoundException('Menu channel not found for this business');
    }
    if (!channel.isActive) {
      throw new ConflictException('Cannot create order on an inactive menu channel');
    }
  }

  private async generateNextOrderNumber(
    db: DbExecutor,
    outletId: string,
    prefix = 'ORD',
  ): Promise<string> {
    const seq = await db.outletOrderSequence.upsert({
      where: { outletId },
      create: { outletId, lastOrderSeq: 1, lastKotSeq: 0 },
      update: { lastOrderSeq: { increment: 1 } },
      select: { lastOrderSeq: true },
    });
    const cleanPrefix = prefix.trim().toUpperCase() || 'ORD';
    return `${cleanPrefix}-${String(seq.lastOrderSeq).padStart(4, '0')}`;
  }

  private async resolveEffectiveOutletSettings(
    db: DbExecutor,
    outletId: string,
    businessId: string,
    preferences: Prisma.JsonValue | null | undefined,
  ): Promise<OutletTaxAndPricingSettings> {
    const base = this.taxEngine.resolveOutletSettings(preferences);

    const dbWithSettings: Partial<DbExecutor> = db;

    const posConfig =
      typeof dbWithSettings.posConfiguration?.findUnique === 'function'
        ? await dbWithSettings.posConfiguration.findUnique({
            where: { outletId },
          })
        : null;

    const taxConfigs =
      typeof dbWithSettings.taxConfiguration?.findMany === 'function'
        ? await dbWithSettings.taxConfiguration.findMany({
            where: { businessId, isActive: true },
            orderBy: [{ createdAt: 'asc' }],
          })
        : [];

    let defaultTaxRate = base.defaultTaxRate;
    let configuredTaxRules: ConfiguredTaxRuleInput[] | undefined;
    const taxRatesByClass = { ...base.taxRatesByClass };

    if (taxConfigs.length > 0) {
      const allRules = taxConfigs.filter((t) => t.applicableTo.toUpperCase() === 'ALL');
      if (allRules.length > 0) {
        const nonCompound = allRules.filter((t) => !t.isCompound);
        const compound = allRules.filter((t) => t.isCompound);
        let runningRate = nonCompound.reduce(
          (acc, t) => acc.plus(new Prisma.Decimal(t.rate)),
          ZERO,
        );
        const builtRules: ConfiguredTaxRuleInput[] = nonCompound.map((t) => ({
          taxLabel: t.taxLabel,
          rate: new Prisma.Decimal(t.rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
          isCompound: false,
        }));
        for (const comp of compound) {
          const compRate = new Prisma.Decimal(comp.rate);
          const effectiveCompRate = HUNDRED.plus(runningRate)
            .times(compRate)
            .div(HUNDRED)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
          runningRate = runningRate.plus(effectiveCompRate);
          builtRules.push({
            taxLabel: comp.taxLabel,
            rate: effectiveCompRate,
            isCompound: true,
          });
        }
        defaultTaxRate = runningRate.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        configuredTaxRules = builtRules;
      }

      const scopedGroups = new Map<string, Prisma.Decimal>();
      for (const rule of taxConfigs) {
        const scope = rule.applicableTo.toUpperCase();
        if (scope === 'ALL') continue;
        scopedGroups.set(scope, (scopedGroups.get(scope) ?? ZERO).plus(rule.rate));
      }
      for (const [scope, totalScopeRate] of scopedGroups.entries()) {
        taxRatesByClass[scope] = totalScopeRate
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
          .toFixed(2);
      }
    }

    return {
      taxMode: posConfig?.taxMode ?? base.taxMode,
      defaultTaxRate,
      taxRatesByClass,
      configuredTaxRules,
      serviceChargePercent: posConfig
        ? new Prisma.Decimal(posConfig.serviceChargePercent)
        : base.serviceChargePercent,
      roundingMethod: posConfig?.roundingMethod ?? base.roundingMethod,
      cashierDiscountLimitPercent: posConfig
        ? new Prisma.Decimal(posConfig.discountLimit)
        : base.cashierDiscountLimitPercent,
      orderNumberPrefix: posConfig?.orderNumberPrefix ?? 'ORD',
    };
  }

  private async resolveItemSnapshot(
    db: DbExecutor,
    params: {
      businessId: string;
      outletId: string;
      channelId: string | null;
      timeZone: string;
      menuItemId: string;
      variantId?: string | null;
      modifiers?: OrderItemModifierInputDto[];
    },
  ): Promise<ResolvedOrderItemSnapshot> {
    const menuItem = await db.menuItem.findFirst({
      where: { id: params.menuItemId, businessId: params.businessId },
      include: {
        variants: true,
        modifierLinks: {
          include: {
            modifierGroup: {
              include: {
                options: true,
              },
            },
          },
        },
      },
    });

    if (!menuItem) {
      throw new NotFoundException('Menu item not found for this business');
    }
    if (menuItem.status !== MenuRecordStatus.ACTIVE) {
      throw new ConflictException(`Menu item '${menuItem.name}' is not active`);
    }

    const [outletMenuItem, availability] = await Promise.all([
      db.outletMenuItem.findUnique({
        where: {
          outletId_menuItemId: { outletId: params.outletId, menuItemId: menuItem.id },
        },
        select: { isEnabled: true, isAvailable: true, customPrice: true },
      }),
      db.menuAvailability.findFirst({
        where: {
          businessId: params.businessId,
          menuItemId: menuItem.id,
          OR: [{ outletId: params.outletId }, { outletId: null }],
        },
        orderBy: [{ outletId: 'desc' }],
        select: { isManuallyEnabled: true, stockStatus: true },
      }),
    ]);

    if (outletMenuItem && (!outletMenuItem.isEnabled || !outletMenuItem.isAvailable)) {
      throw new ConflictException(
        `Menu item '${menuItem.name}' is disabled or unavailable at this outlet`,
      );
    }
    if (
      availability &&
      (!availability.isManuallyEnabled || availability.stockStatus === MenuStockStatus.SOLD_OUT)
    ) {
      throw new ConflictException(
        `Menu item '${menuItem.name}' is currently sold out or unavailable`,
      );
    }

    let variantName: string | null = null;
    let resolvedSku = menuItem.sku;
    let variantPrice: Prisma.Decimal | null = null;

    if (params.variantId) {
      const variant = menuItem.variants.find((v) => v.id === params.variantId);
      if (!variant) {
        throw new BadRequestException('Selected variant does not belong to the menu item');
      }
      if (variant.status !== MenuRecordStatus.ACTIVE || !variant.isAvailable) {
        throw new ConflictException(`Variant '${variant.name}' is currently unavailable`);
      }
      variantName = variant.name;
      resolvedSku = variant.sku ?? menuItem.sku;
      variantPrice = variant.price;
    }

    const resolvedPrice = await this.pricingService.resolveEffectivePrice({
      businessId: params.businessId,
      menuItemId: menuItem.id,
      categoryId: menuItem.categoryId,
      basePrice: menuItem.basePrice,
      taxClassCode: menuItem.taxClassCode,
      variantId: params.variantId ?? null,
      outletId: params.outletId,
      channelId: params.channelId,
      at: new Date(),
      timeZone: params.timeZone,
      preloaded: {
        variantPrice,
        ...(outletMenuItem ? { outletCustomPrice: outletMenuItem.customPrice } : {}),
      },
    });

    const resolvedModifiers = this.resolveModifiersForItem(
      menuItem.name,
      menuItem.modifierLinks,
      params.modifiers ?? [],
    );

    return {
      menuItemId: menuItem.id,
      variantId: params.variantId ?? null,
      categoryId: menuItem.categoryId,
      name: menuItem.name,
      variantName,
      sku: resolvedSku,
      taxClassCode: menuItem.taxClassCode,
      unitPrice: new Prisma.Decimal(resolvedPrice.effectivePrice),
      modifiers: resolvedModifiers,
    };
  }

  private resolveModifiersForItem(
    itemName: string,
    modifierLinks: Array<{
      modifierGroup: {
        id: string;
        name: string;
        isMandatory: boolean;
        minSelections: number;
        maxSelections: number;
        status: MenuRecordStatus;
        options: Array<{
          id: string;
          name: string;
          additionalPrice: Prisma.Decimal;
          maxQuantity: number;
          status: MenuRecordStatus;
        }>;
      };
    }>,
    requestedModifiers: OrderItemModifierInputDto[],
  ) {
    const groupByOptionId = new Map<
      string,
      {
        group: (typeof modifierLinks)[number]['modifierGroup'];
        option: (typeof modifierLinks)[number]['modifierGroup']['options'][number];
      }
    >();

    for (const link of modifierLinks) {
      if (link.modifierGroup.status !== MenuRecordStatus.ACTIVE) {
        continue;
      }
      for (const option of link.modifierGroup.options) {
        groupByOptionId.set(option.id, { group: link.modifierGroup, option });
      }
    }

    const selectionCountByGroup = new Map<string, number>();
    const resolved: ResolvedOrderItemSnapshot['modifiers'] = [];

    for (const modInput of requestedModifiers) {
      const match = groupByOptionId.get(modInput.modifierOptionId);
      if (!match) {
        throw new BadRequestException(
          `Modifier option '${modInput.modifierOptionId}' is not linked to '${itemName}'`,
        );
      }
      if (match.option.status !== MenuRecordStatus.ACTIVE) {
        throw new ConflictException(`Modifier option '${match.option.name}' is not active`);
      }
      const qty = modInput.quantity ?? 1;
      if (qty > match.option.maxQuantity) {
        throw new BadRequestException(
          `Modifier option '${match.option.name}' quantity (${qty}) exceeds max (${match.option.maxQuantity})`,
        );
      }

      const prevCount = selectionCountByGroup.get(match.group.id) ?? 0;
      const nextCount = prevCount + 1;
      if (nextCount > match.group.maxSelections) {
        throw new BadRequestException(
          `Selections for modifier group '${match.group.name}' exceed max (${match.group.maxSelections})`,
        );
      }
      selectionCountByGroup.set(match.group.id, nextCount);

      resolved.push({
        modifierGroupId: match.group.id,
        modifierOptionId: match.option.id,
        name: match.option.name,
        additionalPrice: match.option.additionalPrice,
        quantity: qty,
      });
    }

    for (const link of modifierLinks) {
      const group = link.modifierGroup;
      if (group.status !== MenuRecordStatus.ACTIVE) {
        continue;
      }
      const selected = selectionCountByGroup.get(group.id) ?? 0;
      const requiredMin = group.isMandatory
        ? Math.max(1, group.minSelections)
        : group.minSelections;
      if (selected < requiredMin) {
        throw new BadRequestException(
          `Modifier group '${group.name}' requires at least ${requiredMin} selection(s)`,
        );
      }
    }

    return resolved;
  }

  async recalculateOrderTotals(
    db: DbExecutor,
    orderId: string,
    outletPreferences: Prisma.JsonValue | null | undefined,
  ) {
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          where: { status: { not: OrderItemStatus.CANCELLED } },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: { modifiers: true },
        },
        discounts: {
          orderBy: [{ createdAt: 'asc' }],
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const settings = await this.resolveEffectiveOutletSettings(
      db,
      order.outletId,
      order.businessId,
      outletPreferences,
    );
    const activeItemIds = new Set(order.items.map((item) => item.id));

    const itemGrossMap = new Map<string, Prisma.Decimal>();
    for (const item of order.items) {
      const modPerUnit = item.modifiers.reduce(
        (acc, mod) => acc.plus(new Prisma.Decimal(mod.additionalPrice).times(mod.quantity)),
        ZERO,
      );
      const gross = new Prisma.Decimal(item.unitPrice)
        .plus(modPerUnit)
        .times(item.quantity)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      itemGrossMap.set(item.id, gross);
    }

    const itemDiscountTotals = new Map<string, Prisma.Decimal>();
    let orderLevelDiscountAmount = ZERO;

    for (const discount of order.discounts) {
      if (discount.targetItemId) {
        if (!activeItemIds.has(discount.targetItemId)) {
          await db.orderDiscount.update({
            where: { id: discount.id },
            data: { discountAmount: ZERO },
          });
          continue;
        }
        const itemGross = itemGrossMap.get(discount.targetItemId) ?? ZERO;
        const alreadyDiscounted = itemDiscountTotals.get(discount.targetItemId) ?? ZERO;
        const remaining = Prisma.Decimal.max(ZERO, itemGross.minus(alreadyDiscounted));

        let nextAmount =
          discount.discountType === DiscountType.PERCENTAGE && discount.percentage
            ? itemGross
                .times(discount.percentage)
                .div(HUNDRED)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            : new Prisma.Decimal(discount.discountAmount);
        nextAmount = Prisma.Decimal.min(remaining, nextAmount).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP,
        );

        if (!nextAmount.equals(discount.discountAmount)) {
          await db.orderDiscount.update({
            where: { id: discount.id },
            data: { discountAmount: nextAmount },
          });
        }
        itemDiscountTotals.set(discount.targetItemId, alreadyDiscounted.plus(nextAmount));
      } else {
        const currentRemainingOrderBase = order.items.reduce((acc, item) => {
          const g = itemGrossMap.get(item.id) ?? ZERO;
          const d = itemDiscountTotals.get(item.id) ?? ZERO;
          return acc.plus(Prisma.Decimal.max(ZERO, g.minus(d)));
        }, ZERO);
        const remainingOrderPool = Prisma.Decimal.max(
          ZERO,
          currentRemainingOrderBase.minus(orderLevelDiscountAmount),
        );

        let nextAmount =
          discount.discountType === DiscountType.PERCENTAGE && discount.percentage
            ? remainingOrderPool
                .times(discount.percentage)
                .div(HUNDRED)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            : new Prisma.Decimal(discount.discountAmount);
        nextAmount = Prisma.Decimal.min(remainingOrderPool, nextAmount).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP,
        );

        if (!nextAmount.equals(discount.discountAmount)) {
          await db.orderDiscount.update({
            where: { id: discount.id },
            data: { discountAmount: nextAmount },
          });
        }
        orderLevelDiscountAmount = orderLevelDiscountAmount.plus(nextAmount);
      }
    }

    const calculation = this.taxEngine.calculateOrderTotals({
      items: order.items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        modifierPerUnitTotal: item.modifiers.reduce(
          (acc, mod) => acc.plus(new Prisma.Decimal(mod.additionalPrice).times(mod.quantity)),
          ZERO,
        ),
        taxClassCode: item.taxClassCode,
        explicitDiscountAmount: itemDiscountTotals.get(item.id) ?? ZERO,
      })),
      orderLevelDiscountAmount,
      taxMode: order.taxMode,
      defaultTaxRate: settings.defaultTaxRate,
      taxRatesByClass: settings.taxRatesByClass,
      configuredTaxRules: settings.configuredTaxRules,
      serviceChargePercent: settings.serviceChargePercent,
      deliveryFee: order.deliveryFee,
      roundingMethod: settings.roundingMethod,
    });

    for (const calcItem of calculation.itemTotals) {
      await db.orderItem.update({
        where: { id: calcItem.id },
        data: {
          taxRate: calcItem.taxRate,
          discountAmount: calcItem.explicitDiscountAmount,
          lineTotal: calcItem.lineTotal,
        },
      });
    }

    await db.orderTaxLine.deleteMany({ where: { orderId } });
    if (calculation.taxLines.length > 0) {
      await db.orderTaxLine.createMany({
        data: calculation.taxLines.map((line) => ({
          orderId,
          taxLabel: line.taxLabel,
          taxRate: line.taxRate,
          taxableAmount: line.taxableAmount,
          taxAmount: line.taxAmount,
        })),
      });
    }

    const balanceDue = Prisma.Decimal.max(
      ZERO,
      calculation.totalAmount.minus(order.paidAmount),
    ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    return db.order.update({
      where: { id: orderId },
      data: {
        subtotal: calculation.subtotal,
        discountAmount: calculation.discountAmount,
        taxAmount: calculation.taxAmount,
        serviceCharge: calculation.serviceCharge,
        roundingAmount: calculation.roundingAmount,
        totalAmount: calculation.totalAmount,
        balanceDue,
      },
      include: orderDetailInclude,
    });
  }

  private async maybeReleaseTableIfIdle(
    db: DbExecutor,
    tableId: string | null,
    excludeOrderId: string,
    targetStatus: TableStatus,
    outletId: string,
    businessId: string,
  ): Promise<void> {
    if (!tableId) {
      return;
    }

    const otherActiveOrders = await db.order.count({
      where: {
        tableId,
        id: { not: excludeOrderId },
        status: { in: ACTIVE_ORDER_STATUSES },
      },
    });
    if (otherActiveOrders > 0) {
      return;
    }

    const table = await db.table.findUnique({
      where: { id: tableId },
      select: { id: true, status: true, tableNumber: true },
    });
    if (!table || table.status === TableStatus.INACTIVE) {
      return;
    }

    await db.table.update({
      where: { id: tableId },
      data: { status: targetStatus },
    });

    await this.eventPublisher.publish('table.status_changed', {
      businessId,
      outletId,
      tableId: table.id,
      tableNumber: table.tableNumber,
      status: targetStatus,
    });
  }

  async createOrder(
    outletId: string,
    dto: CreateOrderDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);

    if (outlet.settings?.operationalStatus === OutletOperationalStatus.CLOSED) {
      throw new ConflictException('Cannot create orders while outlet is closed');
    }

    const outletSettings = await this.resolveEffectiveOutletSettings(
      this.prisma,
      outletId,
      outlet.businessId,
      outlet.settings?.preferences,
    );
    const resolvedTaxMode: TaxMode = dto.taxMode ?? outletSettings.taxMode;
    const timeZone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';

    if (this.dayEndService) {
      await this.dayEndService.assertBusinessDateOpenForOrders(outletId, timeZone);
    }

    if (dto.channelId) {
      await this.resolveChannelForOrder(this.prisma, outlet.businessId, dto.channelId);
    }

    let resolvedGuestName = dto.guestName ?? null;
    let resolvedGuestPhone = dto.guestPhone ?? null;
    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, businessId: outlet.businessId },
        select: { id: true, name: true, phone: true, status: true },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found for this business');
      }
      if (customer.status === 'BLACKLISTED') {
        throw new ConflictException('Cannot create order for a blacklisted customer');
      }
      resolvedGuestName = resolvedGuestName ?? customer.name;
      resolvedGuestPhone = resolvedGuestPhone ?? customer.phone;
    }

    let resolvedSectionId = dto.sectionId ?? null;
    let resolvedTable: {
      id: string;
      sectionId: string;
      status: TableStatus;
      tableNumber: string;
    } | null = null;

    if (dto.tableId) {
      resolvedTable = await this.resolveTableForOrder(this.prisma, outletId, dto.tableId);
      if (!resolvedSectionId) {
        resolvedSectionId = resolvedTable.sectionId;
      }
    } else if (resolvedSectionId) {
      await this.resolveSectionForOrder(this.prisma, outletId, resolvedSectionId);
    }

    if (dto.assignedCaptainId) {
      await this.verifyStaffAssignment(
        this.prisma,
        outletId,
        outlet.businessId,
        dto.assignedCaptainId,
        'Assigned captain',
      );
    }
    if (dto.cashierId) {
      await this.verifyStaffAssignment(
        this.prisma,
        outletId,
        outlet.businessId,
        dto.cashierId,
        'Assigned cashier',
      );
    }

    const itemSnapshots: ResolvedOrderItemSnapshot[] = [];
    if (dto.items && dto.items.length > 0) {
      for (const itemDto of dto.items) {
        const snap = await this.resolveItemSnapshot(this.prisma, {
          businessId: outlet.businessId,
          outletId,
          channelId: dto.channelId ?? null,
          timeZone,
          menuItemId: itemDto.menuItemId,
          variantId: itemDto.variantId ?? null,
          modifiers: itemDto.modifiers,
        });
        itemSnapshots.push(snap);
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.generateNextOrderNumber(
        tx,
        outletId,
        outletSettings.orderNumberPrefix,
      );
      const deliveryFee = dto.deliveryFee ? new Prisma.Decimal(dto.deliveryFee) : ZERO;

      const order = await tx.order.create({
        data: {
          businessId: outlet.businessId,
          outletId,
          orderNumber,
          orderType: dto.orderType,
          status: OrderStatus.DRAFT,
          taxMode: resolvedTaxMode,
          tableId: resolvedTable?.id ?? null,
          sectionId: resolvedSectionId,
          customerId: dto.customerId ?? null,
          channelId: dto.channelId ?? null,
          guestName: resolvedGuestName,
          guestPhone: resolvedGuestPhone,
          guestCount: dto.guestCount ?? null,
          ...(dto.deliveryAddress !== undefined
            ? { deliveryAddress: dto.deliveryAddress as Prisma.InputJsonValue }
            : {}),
          deliveryFee,
          aggregatorOrderId: dto.aggregatorOrderId ?? null,
          aggregatorPlatform: dto.aggregatorPlatform ?? null,
          notes: dto.notes ?? null,
          internalNotes: dto.internalNotes ?? null,
          assignedCaptainId: dto.assignedCaptainId ?? null,
          cashierId: dto.cashierId ?? null,
          createdById: actor.id,
          subtotal: ZERO,
          discountAmount: ZERO,
          taxAmount: ZERO,
          serviceCharge: outletSettings.serviceChargePercent,
          roundingAmount: ZERO,
          totalAmount: deliveryFee,
          paidAmount: ZERO,
          balanceDue: deliveryFee,
        },
      });

      if (resolvedTable && dto.orderType === OrderType.DINE_IN) {
        if (
          resolvedTable.status === TableStatus.AVAILABLE ||
          resolvedTable.status === TableStatus.RESERVED ||
          resolvedTable.status === TableStatus.CLEANING
        ) {
          await tx.table.update({
            where: { id: resolvedTable.id },
            data: { status: TableStatus.OCCUPIED },
          });
        }
      }

      if (dto.items && dto.items.length > 0) {
        for (let idx = 0; idx < dto.items.length; idx++) {
          const reqItem = dto.items[idx];
          const snap = itemSnapshots[idx];
          const modUnit = snap.modifiers.reduce(
            (acc, m) => acc.plus(new Prisma.Decimal(m.additionalPrice).times(m.quantity)),
            ZERO,
          );
          const initialLineTotal = snap.unitPrice
            .plus(modUnit)
            .times(reqItem.quantity)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

          await tx.orderItem.create({
            data: {
              orderId: order.id,
              menuItemId: snap.menuItemId,
              variantId: snap.variantId,
              categoryId: snap.categoryId,
              name: snap.name,
              variantName: snap.variantName,
              sku: snap.sku,
              taxClassCode: snap.taxClassCode,
              quantity: reqItem.quantity,
              unitPrice: snap.unitPrice,
              taxRate: ZERO,
              discountAmount: ZERO,
              lineTotal: initialLineTotal,
              status: OrderItemStatus.PENDING,
              notes: reqItem.notes ?? null,
              sortOrder: idx,
              ...(snap.modifiers.length > 0
                ? {
                    modifiers: {
                      create: snap.modifiers.map((m) => ({
                        modifierGroupId: m.modifierGroupId,
                        modifierOptionId: m.modifierOptionId,
                        name: m.name,
                        additionalPrice: m.additionalPrice,
                        quantity: m.quantity,
                      })),
                    },
                  }
                : {}),
            },
          });
        }
      }

      return this.recalculateOrderTotals(tx, order.id, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.created',
      targetType: 'ORDER',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: {
        orderNumber: created.orderNumber,
        orderType: created.orderType,
        tableId: created.tableId,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.created', {
      orderId: created.id,
      orderNumber: created.orderNumber,
      outletId,
      businessId: outlet.businessId,
      status: created.status,
      orderType: created.orderType,
    });

    if (
      resolvedTable &&
      dto.orderType === OrderType.DINE_IN &&
      (resolvedTable.status === TableStatus.AVAILABLE ||
        resolvedTable.status === TableStatus.RESERVED ||
        resolvedTable.status === TableStatus.CLEANING)
    ) {
      await this.eventPublisher.publish('table.status_changed', {
        businessId: outlet.businessId,
        outletId,
        tableId: resolvedTable.id,
        tableNumber: resolvedTable.tableNumber,
        status: TableStatus.OCCUPIED,
      });
    }

    return toOrderResponse(created);
  }

  async listOrders(
    outletId: string,
    query: ListOrdersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedOrdersResult> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    await this.getOutletContext(this.prisma, outletId);

    if (
      query.createdById &&
      query.createdById !== actor.id &&
      !actor.isSuperAdmin &&
      !actor.permissions.includes('orders.view_all')
    ) {
      throw new ForbiddenException(
        'Filtering orders by another creator requires orders.view_all permission',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = { outletId };

    if (query.status) {
      where.status = query.status;
    }
    if (query.orderType) {
      where.orderType = query.orderType;
    }
    if (query.tableId) {
      where.tableId = query.tableId;
    }
    if (query.channelId) {
      where.channelId = query.channelId;
    }
    if (query.assignedCaptainId) {
      where.assignedCaptainId = query.assignedCaptainId;
    }
    if (query.createdById) {
      where.createdById = query.createdById;
    }

    if (query.date) {
      where.createdAt = {
        gte: new Date(`${query.date}T00:00:00.000Z`),
        lte: new Date(`${query.date}T23:59:59.999Z`),
      };
    } else if (query.startDate || query.endDate) {
      where.createdAt = {
        ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
        ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
      };
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { orderNumber: { contains: term, mode: 'insensitive' } },
        { guestName: { contains: term, mode: 'insensitive' } },
        { guestPhone: { contains: term, mode: 'insensitive' } },
        { aggregatorOrderId: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map(toOrderResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getOrderById(
    outletId: string,
    orderId: string,
    actor: AuthenticatedUser,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const order = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);
    return toOrderResponse(order);
  }

  async updateOrder(
    outletId: string,
    orderId: string,
    dto: UpdateOrderDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (!ACTIVE_ORDER_STATUSES.includes(existing.status)) {
      throw new ConflictException(`Cannot update order in terminal status '${existing.status}'`);
    }

    let nextSectionId = dto.sectionId !== undefined ? dto.sectionId : existing.sectionId;
    if (dto.tableId) {
      const table = await this.resolveTableForOrder(this.prisma, outletId, dto.tableId);
      if (dto.sectionId === undefined) {
        nextSectionId = table.sectionId;
      }
    } else if (dto.sectionId) {
      await this.resolveSectionForOrder(this.prisma, outletId, dto.sectionId);
    }

    if (dto.assignedCaptainId) {
      await this.verifyStaffAssignment(
        this.prisma,
        outletId,
        outlet.businessId,
        dto.assignedCaptainId,
        'Assigned captain',
      );
    }
    if (dto.cashierId) {
      await this.verifyStaffAssignment(
        this.prisma,
        outletId,
        outlet.businessId,
        dto.cashierId,
        'Assigned cashier',
      );
    }

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, businessId: outlet.businessId },
        select: { id: true, status: true },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found for this business');
      }
      if (customer.status === 'BLACKLISTED') {
        throw new ConflictException('Cannot assign blacklisted customer to order');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          ...(dto.tableId !== undefined ? { tableId: dto.tableId } : {}),
          ...(nextSectionId !== existing.sectionId ? { sectionId: nextSectionId } : {}),
          ...(dto.customerId !== undefined ? { customerId: dto.customerId } : {}),
          ...(dto.taxMode !== undefined ? { taxMode: dto.taxMode } : {}),
          ...(dto.guestName !== undefined ? { guestName: dto.guestName } : {}),
          ...(dto.guestPhone !== undefined ? { guestPhone: dto.guestPhone } : {}),
          ...(dto.guestCount !== undefined ? { guestCount: dto.guestCount } : {}),
          ...(dto.deliveryAddress !== undefined
            ? {
                deliveryAddress:
                  dto.deliveryAddress === null
                    ? Prisma.DbNull
                    : (dto.deliveryAddress as Prisma.InputJsonValue),
              }
            : {}),
          ...(dto.deliveryFee !== undefined
            ? { deliveryFee: new Prisma.Decimal(dto.deliveryFee) }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.internalNotes !== undefined ? { internalNotes: dto.internalNotes } : {}),
          ...(dto.assignedCaptainId !== undefined
            ? { assignedCaptainId: dto.assignedCaptainId }
            : {}),
          ...(dto.cashierId !== undefined ? { cashierId: dto.cashierId } : {}),
        },
      });

      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.updated',
      targetType: 'ORDER',
      targetId: updated.id,
      status: 'SUCCESS',
      metadata: { orderNumber: updated.orderNumber },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async addOrderItem(
    orderId: string,
    dto: AddOrderItemDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    const existing = await this.getOrderOrThrow(this.prisma, orderId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (!CART_EDITABLE_ORDER_STATUSES.includes(existing.status)) {
      throw new BadRequestException(
        `Items can only be added while order is DRAFT or CONFIRMED (current status: ${existing.status})`,
      );
    }

    const outlet = await this.getOutletContext(this.prisma, existing.outletId);
    const timeZone = outlet.settings?.timezone ?? outlet.timezone ?? 'UTC';
    const snap = await this.resolveItemSnapshot(this.prisma, {
      businessId: existing.businessId,
      outletId: existing.outletId,
      channelId: existing.channelId,
      timeZone,
      menuItemId: dto.menuItemId,
      variantId: dto.variantId ?? null,
      modifiers: dto.modifiers,
    });

    const nextSortOrder =
      existing.items.length > 0 ? Math.max(...existing.items.map((i) => i.sortOrder)) + 1 : 0;

    const updated = await this.prisma.$transaction(async (tx) => {
      const modUnit = snap.modifiers.reduce(
        (acc, m) => acc.plus(new Prisma.Decimal(m.additionalPrice).times(m.quantity)),
        ZERO,
      );
      const initialLineTotal = snap.unitPrice
        .plus(modUnit)
        .times(dto.quantity)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      await tx.orderItem.create({
        data: {
          orderId,
          menuItemId: snap.menuItemId,
          variantId: snap.variantId,
          categoryId: snap.categoryId,
          name: snap.name,
          variantName: snap.variantName,
          sku: snap.sku,
          taxClassCode: snap.taxClassCode,
          quantity: dto.quantity,
          unitPrice: snap.unitPrice,
          taxRate: ZERO,
          discountAmount: ZERO,
          lineTotal: initialLineTotal,
          status: OrderItemStatus.PENDING,
          notes: dto.notes ?? null,
          sortOrder: nextSortOrder,
          ...(snap.modifiers.length > 0
            ? {
                modifiers: {
                  create: snap.modifiers.map((m) => ({
                    modifierGroupId: m.modifierGroupId,
                    modifierOptionId: m.modifierOptionId,
                    name: m.name,
                    additionalPrice: m.additionalPrice,
                    quantity: m.quantity,
                  })),
                },
              }
            : {}),
        },
      });

      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'order.item_added',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: {
        menuItemId: dto.menuItemId,
        quantity: dto.quantity,
        unitPrice: formatDecimalMoney(snap.unitPrice),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async updateOrderItem(
    orderId: string,
    itemId: string,
    dto: UpdateOrderItemDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    const existing = await this.getOrderOrThrow(this.prisma, orderId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (!CART_EDITABLE_ORDER_STATUSES.includes(existing.status)) {
      throw new BadRequestException(
        `Items cannot be updated when order is in '${existing.status}' status`,
      );
    }

    const item = existing.items.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException('Order item not found on this order');
    }
    if (item.status !== OrderItemStatus.PENDING || item.kotId !== null) {
      throw new BadRequestException('Items already sent to kitchen cannot be modified');
    }

    const outlet = await this.getOutletContext(this.prisma, existing.outletId);

    let resolvedNewModifiers: ResolvedOrderItemSnapshot['modifiers'] | null = null;
    if (dto.modifiers !== undefined) {
      const menuItem = await this.prisma.menuItem.findUnique({
        where: { id: item.menuItemId },
        include: {
          modifierLinks: {
            include: {
              modifierGroup: {
                include: { options: true },
              },
            },
          },
        },
      });
      if (!menuItem) {
        throw new NotFoundException('Referenced menu item no longer exists');
      }
      resolvedNewModifiers = this.resolveModifiersForItem(
        item.name,
        menuItem.modifierLinks,
        dto.modifiers,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (resolvedNewModifiers !== null) {
        await tx.orderItemModifier.deleteMany({ where: { orderItemId: itemId } });
        if (resolvedNewModifiers.length > 0) {
          await tx.orderItemModifier.createMany({
            data: resolvedNewModifiers.map((m) => ({
              orderItemId: itemId,
              modifierGroupId: m.modifierGroupId,
              modifierOptionId: m.modifierOptionId,
              name: m.name,
              additionalPrice: m.additionalPrice,
              quantity: m.quantity,
            })),
          });
        }
      }

      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });

      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'order.item_updated',
      targetType: 'ORDER_ITEM',
      targetId: itemId,
      status: 'SUCCESS',
      metadata: { orderId, quantity: dto.quantity },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async removeOrderItem(
    orderId: string,
    itemId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    const existing = await this.getOrderOrThrow(this.prisma, orderId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (!CART_EDITABLE_ORDER_STATUSES.includes(existing.status)) {
      throw new BadRequestException(
        `Items cannot be removed when order is in '${existing.status}' status`,
      );
    }

    const item = existing.items.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException('Order item not found on this order');
    }
    if (item.status !== OrderItemStatus.PENDING || item.kotId !== null) {
      throw new BadRequestException(
        'Items already sent to kitchen are locked and cannot be removed',
      );
    }

    const outlet = await this.getOutletContext(this.prisma, existing.outletId);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderDiscount.deleteMany({ where: { orderId, targetItemId: itemId } });
      await tx.orderItem.delete({ where: { id: itemId } });
      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'order.item_removed',
      targetType: 'ORDER_ITEM',
      targetId: itemId,
      status: 'SUCCESS',
      metadata: { orderId, itemName: item.name },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async applyDiscount(
    orderId: string,
    dto: ApplyDiscountDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    const existing = await this.getOrderOrThrow(this.prisma, orderId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (!ACTIVE_ORDER_STATUSES.includes(existing.status)) {
      throw new ConflictException(`Cannot apply discount to order in status '${existing.status}'`);
    }
    if (existing.items.filter((i) => i.status !== OrderItemStatus.CANCELLED).length === 0) {
      throw new BadRequestException('Cannot apply discount to an empty order');
    }

    const outlet = await this.getOutletContext(this.prisma, existing.outletId);
    const settings = await this.resolveEffectiveOutletSettings(
      this.prisma,
      existing.outletId,
      existing.businessId,
      outlet.settings?.preferences,
    );

    let effectiveDto = dto;
    let validatedCouponId: string | null = null;
    if (dto.discountType === DiscountType.COUPON && dto.code && this.couponValidationService) {
      const activeOrderItems = existing.items.filter((i) => i.status !== OrderItemStatus.CANCELLED);
      const remainingBase = Prisma.Decimal.max(
        ZERO,
        existing.subtotal.minus(existing.discountAmount),
      );
      const validation = await this.couponValidationService.validate({
        businessId: existing.businessId,
        code: dto.code,
        orderAmount: remainingBase,
        customerId: existing.customerId ?? null,
        itemIds: activeOrderItems.map((i) => i.menuItemId),
      });
      if (!validation.valid || !validation.couponId) {
        throw new BadRequestException(validation.reason ?? 'Invalid coupon code');
      }
      validatedCouponId = validation.couponId;
      effectiveDto = {
        ...dto,
        value: validation.discountAmount,
      };
    }

    const evaluated = await this.discountEngine.evaluateDiscount({
      businessId: existing.businessId,
      outletId: existing.outletId,
      subtotal: existing.subtotal,
      existingTotalDiscount: existing.discountAmount,
      items: existing.items.map((item) => ({
        id: item.id,
        lineTotal: item.lineTotal,
        discountAmount: item.discountAmount,
        isCancelled: item.status === OrderItemStatus.CANCELLED,
      })),
      dto: effectiveDto,
      actor,
      cashierDiscountLimitPercent: settings.cashierDiscountLimitPercent,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderDiscount.create({
        data: {
          orderId,
          discountType: evaluated.discountType,
          label: evaluated.label,
          code: evaluated.code,
          targetItemId: evaluated.targetItemId,
          percentage: evaluated.percentage,
          discountAmount: evaluated.discountAmount,
          approvedById: evaluated.approvedById,
          approvalReason: evaluated.approvalReason,
        },
      });

      if (validatedCouponId) {
        await tx.couponUsage.create({
          data: {
            couponId: validatedCouponId,
            customerId: existing.customerId ?? null,
            orderId,
            discountAmount: evaluated.discountAmount,
          },
        });
        await tx.coupon.update({
          where: { id: validatedCouponId },
          data: { usageCount: { increment: 1 } },
        });
      }

      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'order.discount_applied',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: {
        discountType: evaluated.discountType,
        label: evaluated.label,
        discountAmount: formatDecimalMoney(evaluated.discountAmount),
        approvedById: evaluated.approvedById,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async removeDiscount(
    orderId: string,
    discountId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    const existing = await this.getOrderOrThrow(this.prisma, orderId);
    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (!ACTIVE_ORDER_STATUSES.includes(existing.status)) {
      throw new ConflictException(
        `Cannot remove discount from order in status '${existing.status}'`,
      );
    }

    const discount = existing.discounts.find((d) => d.id === discountId);
    if (!discount) {
      throw new NotFoundException('Order discount not found on this order');
    }

    const outlet = await this.getOutletContext(this.prisma, existing.outletId);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderDiscount.delete({ where: { id: discountId } });
      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'order.discount_removed',
      targetType: 'ORDER_DISCOUNT',
      targetId: discountId,
      status: 'SUCCESS',
      metadata: { orderId, label: discount.label },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toOrderResponse(updated);
  }

  async confirmOrder(
    outletId: string,
    orderId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (existing.status !== OrderStatus.DRAFT) {
      throw new ConflictException(
        `Only DRAFT orders can be confirmed (current status: ${existing.status})`,
      );
    }

    const activeItems = existing.items.filter((i) => i.status !== OrderItemStatus.CANCELLED);
    if (activeItems.length === 0) {
      throw new BadRequestException('Cannot confirm an empty order without items');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CONFIRMED,
          confirmedAt: new Date(),
        },
      });
      return this.recalculateOrderTotals(tx, orderId, outlet.settings?.preferences);
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.confirmed',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: { orderNumber: updated.orderNumber },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.confirmed', {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      outletId,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });

    return toOrderResponse(updated);
  }

  async serveOrder(
    outletId: string,
    orderId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (existing.status !== OrderStatus.READY) {
      throw new ConflictException(
        `Only READY orders can be marked SERVED (current status: ${existing.status})`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: {
          orderId,
          status: {
            in: [
              OrderItemStatus.PENDING,
              OrderItemStatus.SENT_TO_KITCHEN,
              OrderItemStatus.PREPARING,
              OrderItemStatus.READY,
            ],
          },
        },
        data: { status: OrderItemStatus.SERVED },
      });

      return tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.SERVED,
          servedAt: new Date(),
        },
        include: orderDetailInclude,
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.served',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: { orderNumber: updated.orderNumber },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.served', {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      outletId,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });

    return toOrderResponse(updated);
  }

  async completeOrder(
    outletId: string,
    orderId: string,
    dto: CompleteOrderDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (existing.status !== OrderStatus.SERVED) {
      throw new ConflictException(
        `Only SERVED orders can be completed (current status: ${existing.status})`,
      );
    }

    const nextTableStatus = dto.nextTableStatus ?? TableStatus.CLEANING;

    const updated = await this.prisma.$transaction(async (tx) => {
      const completed = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.COMPLETED,
          completedAt: new Date(),
        },
        include: orderDetailInclude,
      });

      if (completed.orderType === OrderType.DINE_IN && completed.tableId) {
        await this.maybeReleaseTableIfIdle(
          tx,
          completed.tableId,
          orderId,
          nextTableStatus,
          outletId,
          outlet.businessId,
        );
      }

      return completed;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.completed',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: {
        orderNumber: updated.orderNumber,
        totalAmount: formatDecimalMoney(updated.totalAmount),
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.completed', {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      outletId,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });

    if (this.stockDeductionService) {
      await this.stockDeductionService.deductForOrder(updated.id);
    }

    if (this.loyaltyService) {
      await this.loyaltyService.earnPointsForCompletedOrder(updated.id);
    }

    return toOrderResponse(updated);
  }

  async cancelOrder(
    outletId: string,
    orderId: string,
    dto: CancelOrderDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (!CANCELLABLE_ORDER_STATUSES.includes(existing.status)) {
      throw new ConflictException(`Cannot cancel order in status '${existing.status}'`);
    }

    const defaultNextTableStatus =
      existing.status === OrderStatus.DRAFT || existing.status === OrderStatus.CONFIRMED
        ? TableStatus.AVAILABLE
        : TableStatus.CLEANING;
    const nextTableStatus = dto.nextTableStatus ?? defaultNextTableStatus;
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({
        where: { orderId, status: { not: OrderItemStatus.CANCELLED } },
        data: { status: OrderItemStatus.CANCELLED },
      });

      await tx.kot.updateMany({
        where: { orderId, status: { in: CANCELLABLE_KOT_STATUSES } },
        data: {
          status: KotStatus.REJECTED,
          rejectedAt: now,
          rejectReason: `Order cancelled: ${dto.cancelReason}`,
        },
      });

      const cancelled = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: dto.cancelReason,
          balanceDue: ZERO,
        },
        include: orderDetailInclude,
      });

      if (cancelled.orderType === OrderType.DINE_IN && cancelled.tableId) {
        await this.maybeReleaseTableIfIdle(
          tx,
          cancelled.tableId,
          orderId,
          nextTableStatus,
          outletId,
          outlet.businessId,
        );
      }

      return cancelled;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.cancelled',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: {
        orderNumber: updated.orderNumber,
        cancelReason: dto.cancelReason,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.cancelled', {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      outletId,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });

    return toOrderResponse(updated);
  }

  async voidOrder(
    outletId: string,
    orderId: string,
    dto: VoidOrderDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderResponseDto> {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.getOutletContext(this.prisma, outletId);
    const existing = await this.getOrderInOutletOrThrow(this.prisma, outletId, orderId);

    if (existing.status === OrderStatus.VOIDED || existing.status === OrderStatus.CANCELLED) {
      throw new ConflictException(`Order is already '${existing.status}'`);
    }

    const nextTableStatus = dto.nextTableStatus ?? TableStatus.CLEANING;
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.kot.updateMany({
        where: { orderId, status: { in: CANCELLABLE_KOT_STATUSES } },
        data: {
          status: KotStatus.REJECTED,
          rejectedAt: now,
          rejectReason: `Order voided: ${dto.reason}`,
        },
      });

      const voided = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.VOIDED,
          voidedAt: now,
          voidReason: dto.reason,
          voidedById: actor.id,
          balanceDue: ZERO,
        },
        include: orderDetailInclude,
      });

      if (voided.orderType === OrderType.DINE_IN && voided.tableId) {
        await this.maybeReleaseTableIfIdle(
          tx,
          voided.tableId,
          orderId,
          nextTableStatus,
          outletId,
          outlet.businessId,
        );
      }

      return voided;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'order.voided',
      targetType: 'ORDER',
      targetId: orderId,
      status: 'SUCCESS',
      metadata: {
        orderNumber: updated.orderNumber,
        reason: dto.reason,
        previousStatus: existing.status,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    await this.eventPublisher.publish('order.voided', {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      outletId,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });

    return toOrderResponse(updated);
  }
}
