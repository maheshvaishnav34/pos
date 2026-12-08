import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  DiscountType,
  KotStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  TaxMode,
} from '../../../generated/prisma/enums.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';

export class OrderItemModifierResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  modifierGroupId!: string;

  @ApiProperty()
  modifierOptionId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ example: '30.00' })
  additionalPrice!: string;

  @ApiProperty()
  quantity!: number;
}

export class OrderItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  menuItemId!: string;

  @ApiPropertyOptional({ nullable: true })
  variantId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  categoryId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  variantName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  sku!: string | null;

  @ApiPropertyOptional({ nullable: true })
  taxClassCode!: string | null;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ example: '250.00' })
  unitPrice!: string;

  @ApiProperty({ example: '5.00' })
  taxRate!: string;

  @ApiProperty({ example: '0.00' })
  discountAmount!: string;

  @ApiProperty({ example: '500.00' })
  lineTotal!: string;

  @ApiProperty({ enum: OrderItemStatus })
  status!: OrderItemStatus;

  @ApiPropertyOptional({ nullable: true })
  kotId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty({ type: [OrderItemModifierResponseDto] })
  modifiers!: OrderItemModifierResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class OrderDiscountResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: DiscountType })
  discountType!: DiscountType;

  @ApiProperty()
  label!: string;

  @ApiPropertyOptional({ nullable: true })
  code!: string | null;

  @ApiPropertyOptional({ nullable: true })
  targetItemId!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '10.00' })
  percentage!: string | null;

  @ApiProperty({ example: '50.00' })
  discountAmount!: string;

  @ApiPropertyOptional({ nullable: true })
  approvedById!: string | null;

  @ApiPropertyOptional({ nullable: true })
  approvalReason!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class OrderTaxLineResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'CGST' })
  taxLabel!: string;

  @ApiProperty({ example: '2.50' })
  taxRate!: string;

  @ApiProperty({ example: '450.00' })
  taxableAmount!: string;

  @ApiProperty({ example: '11.25' })
  taxAmount!: string;
}

export class KotItemSummaryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  menuItemId!: string;

  @ApiPropertyOptional({ nullable: true })
  categoryId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  variantName!: string | null;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ enum: OrderItemStatus })
  status!: OrderItemStatus;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty({ type: [OrderItemModifierResponseDto] })
  modifiers!: OrderItemModifierResponseDto[];
}

export class KotOrderSummaryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderNumber!: string;

  @ApiProperty({ enum: OrderType })
  orderType!: OrderType;

  @ApiProperty({ enum: OrderStatus })
  status!: OrderStatus;

  @ApiPropertyOptional({ nullable: true })
  tableId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  tableNumber!: string | null;
}

export class KotResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderId!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty({ example: 'KOT-0001' })
  kotNumber!: string;

  @ApiProperty({ enum: KotStatus })
  status!: KotStatus;

  @ApiPropertyOptional({ nullable: true })
  stationCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  sentAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  acceptedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  preparedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readyAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  bumpedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  rejectedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  rejectReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  refiredFromKotId!: string | null;

  @ApiProperty()
  createdById!: string;

  @ApiPropertyOptional({ type: KotOrderSummaryResponseDto, nullable: true })
  order?: KotOrderSummaryResponseDto | null;

  @ApiPropertyOptional({ type: [KotItemSummaryResponseDto] })
  items?: KotItemSummaryResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class OrderTableSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tableNumber!: string;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiProperty()
  sectionId!: string;
}

export class OrderResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty({ example: 'ORD-0001' })
  orderNumber!: string;

  @ApiProperty({ enum: OrderType })
  orderType!: OrderType;

  @ApiProperty({ enum: OrderStatus })
  status!: OrderStatus;

  @ApiProperty({ enum: TaxMode })
  taxMode!: TaxMode;

  @ApiPropertyOptional({ nullable: true })
  tableId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  sectionId!: string | null;

  @ApiPropertyOptional({ type: OrderTableSummaryDto, nullable: true })
  table?: OrderTableSummaryDto | null;

  @ApiPropertyOptional({ nullable: true })
  channelId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  customerId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestPhone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  guestCount!: number | null;

  @ApiPropertyOptional({ nullable: true })
  deliveryAddress!: Prisma.JsonValue | null;

  @ApiProperty({ example: '0.00' })
  deliveryFee!: string;

  @ApiPropertyOptional({ nullable: true })
  aggregatorOrderId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  aggregatorPlatform!: string | null;

  @ApiProperty({ example: '500.00' })
  subtotal!: string;

  @ApiProperty({ example: '0.00' })
  discountAmount!: string;

  @ApiProperty({ example: '25.00' })
  taxAmount!: string;

  @ApiProperty({ example: '0.00' })
  serviceCharge!: string;

  @ApiProperty({ example: '0.00' })
  roundingAmount!: string;

  @ApiProperty({ example: '525.00' })
  totalAmount!: string;

  @ApiProperty({ example: '0.00' })
  paidAmount!: string;

  @ApiProperty({ example: '525.00' })
  balanceDue!: string;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiPropertyOptional({ nullable: true })
  internalNotes!: string | null;

  @ApiPropertyOptional({ nullable: true })
  confirmedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  preparedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  servedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  voidedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  voidReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  voidedById!: string | null;

  @ApiPropertyOptional({ nullable: true })
  assignedCaptainId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  cashierId!: string | null;

  @ApiProperty()
  createdById!: string;

  @ApiProperty({ type: [OrderItemResponseDto] })
  items!: OrderItemResponseDto[];

  @ApiProperty({ type: [OrderDiscountResponseDto] })
  discounts!: OrderDiscountResponseDto[];

  @ApiProperty({ type: [OrderTaxLineResponseDto] })
  taxLines!: OrderTaxLineResponseDto[];

  @ApiProperty({ type: [KotResponseDto] })
  kots!: KotResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export const orderDetailInclude = {
  table: {
    select: {
      id: true,
      tableNumber: true,
      displayName: true,
      sectionId: true,
    },
  },
  items: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    include: {
      modifiers: {
        orderBy: [{ createdAt: 'asc' as const }],
      },
    },
  },
  discounts: {
    orderBy: [{ createdAt: 'asc' as const }],
  },
  taxLines: {
    orderBy: [{ taxRate: 'asc' as const }, { taxLabel: 'asc' as const }],
  },
  kots: {
    orderBy: [{ createdAt: 'asc' as const }],
  },
} satisfies Prisma.OrderInclude;

export const kotDetailInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      orderType: true,
      status: true,
      tableId: true,
      table: {
        select: {
          tableNumber: true,
        },
      },
    },
  },
  items: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    include: {
      modifiers: {
        orderBy: [{ createdAt: 'asc' as const }],
      },
    },
  },
} satisfies Prisma.KotInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>;
export type KotWithDetails = Prisma.KotGetPayload<{ include: typeof kotDetailInclude }>;
type KotBaseRecord = OrderWithDetails['kots'][number];

export function toKotResponse(kot: KotBaseRecord | KotWithDetails): KotResponseDto {
  const withDetails = kot as Partial<KotWithDetails>;
  return {
    id: kot.id,
    orderId: kot.orderId,
    outletId: kot.outletId,
    kotNumber: kot.kotNumber,
    status: kot.status,
    stationCode: kot.stationCode,
    sentAt: kot.sentAt,
    acceptedAt: kot.acceptedAt,
    preparedAt: kot.preparedAt,
    readyAt: kot.readyAt,
    bumpedAt: kot.bumpedAt,
    rejectedAt: kot.rejectedAt,
    rejectReason: kot.rejectReason,
    refiredFromKotId: kot.refiredFromKotId,
    createdById: kot.createdById,
    ...(withDetails.order
      ? {
          order: {
            id: withDetails.order.id,
            orderNumber: withDetails.order.orderNumber,
            orderType: withDetails.order.orderType,
            status: withDetails.order.status,
            tableId: withDetails.order.tableId,
            tableNumber: withDetails.order.table?.tableNumber ?? null,
          },
        }
      : {}),
    ...(withDetails.items
      ? {
          items: withDetails.items.map((item) => ({
            id: item.id,
            menuItemId: item.menuItemId,
            categoryId: item.categoryId,
            name: item.name,
            variantName: item.variantName,
            quantity: item.quantity,
            status: item.status,
            notes: item.notes,
            modifiers: item.modifiers.map((m) => ({
              id: m.id,
              modifierGroupId: m.modifierGroupId,
              modifierOptionId: m.modifierOptionId,
              name: m.name,
              additionalPrice: formatDecimalMoney(m.additionalPrice),
              quantity: m.quantity,
            })),
          })),
        }
      : {}),
    createdAt: kot.createdAt,
    updatedAt: kot.updatedAt,
  };
}

export function toOrderResponse(order: OrderWithDetails): OrderResponseDto {
  return {
    id: order.id,
    businessId: order.businessId,
    outletId: order.outletId,
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    status: order.status,
    taxMode: order.taxMode,
    tableId: order.tableId,
    sectionId: order.sectionId,
    table: order.table ?? null,
    channelId: order.channelId,
    customerId: order.customerId ?? null,
    guestName: order.guestName,
    guestPhone: order.guestPhone,
    guestCount: order.guestCount,
    deliveryAddress: order.deliveryAddress,
    deliveryFee: formatDecimalMoney(order.deliveryFee),
    aggregatorOrderId: order.aggregatorOrderId,
    aggregatorPlatform: order.aggregatorPlatform,
    subtotal: formatDecimalMoney(order.subtotal),
    discountAmount: formatDecimalMoney(order.discountAmount),
    taxAmount: formatDecimalMoney(order.taxAmount),
    serviceCharge: formatDecimalMoney(order.serviceCharge),
    roundingAmount: formatDecimalMoney(order.roundingAmount),
    totalAmount: formatDecimalMoney(order.totalAmount),
    paidAmount: formatDecimalMoney(order.paidAmount),
    balanceDue: formatDecimalMoney(order.balanceDue),
    notes: order.notes,
    internalNotes: order.internalNotes,
    confirmedAt: order.confirmedAt,
    preparedAt: order.preparedAt,
    servedAt: order.servedAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
    cancelReason: order.cancelReason,
    voidedAt: order.voidedAt,
    voidReason: order.voidReason,
    voidedById: order.voidedById,
    assignedCaptainId: order.assignedCaptainId,
    cashierId: order.cashierId,
    createdById: order.createdById,
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      variantId: item.variantId,
      categoryId: item.categoryId,
      name: item.name,
      variantName: item.variantName,
      sku: item.sku,
      taxClassCode: item.taxClassCode,
      quantity: item.quantity,
      unitPrice: formatDecimalMoney(item.unitPrice),
      taxRate: formatDecimalMoney(item.taxRate),
      discountAmount: formatDecimalMoney(item.discountAmount),
      lineTotal: formatDecimalMoney(item.lineTotal),
      status: item.status,
      kotId: item.kotId,
      notes: item.notes,
      sortOrder: item.sortOrder,
      modifiers: item.modifiers.map((mod) => ({
        id: mod.id,
        modifierGroupId: mod.modifierGroupId,
        modifierOptionId: mod.modifierOptionId,
        name: mod.name,
        additionalPrice: formatDecimalMoney(mod.additionalPrice),
        quantity: mod.quantity,
      })),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })),
    discounts: order.discounts.map((d) => ({
      id: d.id,
      discountType: d.discountType,
      label: d.label,
      code: d.code,
      targetItemId: d.targetItemId,
      percentage: d.percentage ? formatDecimalMoney(d.percentage) : null,
      discountAmount: formatDecimalMoney(d.discountAmount),
      approvedById: d.approvedById,
      approvalReason: d.approvalReason,
      createdAt: d.createdAt,
    })),
    taxLines: order.taxLines.map((t) => ({
      id: t.id,
      taxLabel: t.taxLabel,
      taxRate: formatDecimalMoney(t.taxRate),
      taxableAmount: formatDecimalMoney(t.taxableAmount),
      taxAmount: formatDecimalMoney(t.taxAmount),
    })),
    kots: order.kots.map((k) => toKotResponse(k)),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}
