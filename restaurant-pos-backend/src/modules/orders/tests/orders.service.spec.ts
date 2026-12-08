import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuRecordStatus,
  MenuStockStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  OutletOperationalStatus,
  Prisma,
  RoleScope,
  TableStatus,
  TaxMode,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { PricingService } from '../../menu/pricing/pricing.service.js';
import { OrdersService } from '../orders.service.js';
import { DiscountEngineService } from '../pricing/discount-engine.service.js';
import { TaxEngineService } from '../pricing/tax-engine.service.js';
import { NoopOrderEventPublisher } from '../providers/noop-order-event-publisher.provider.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const TABLE_ID = '33333333-3333-4333-8333-333333333333';
const SECTION_ID = '44444444-4444-4444-8444-444444444444';
const ORDER_ID = '55555555-5555-4555-8555-555555555555';
const ITEM_ID = '66666666-6666-4666-8666-666666666666';
const MENU_ITEM_ID = '77777777-7777-4777-8777-777777777777';

const now = new Date('2026-11-28T10:00:00.000Z');

function makeManager(): AuthenticatedUser {
  return {
    id: 'mgr-1',
    name: 'Outlet Manager',
    email: 'mgr@test.com',
    username: 'mgr1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 30,
    roles: [
      {
        id: 'role-mgr',
        code: 'MANAGER',
        name: 'Outlet Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: [
      'orders.view',
      'orders.create',
      'orders.update',
      'orders.cancel',
      'orders.void',
      'orders.apply_discount',
    ],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

function makeOrderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    businessId: BIZ_ID,
    outletId: OUTLET_ID,
    orderNumber: 'ORD-0001',
    orderType: OrderType.DINE_IN,
    status: OrderStatus.DRAFT,
    taxMode: TaxMode.EXCLUSIVE,
    tableId: TABLE_ID,
    sectionId: SECTION_ID,
    channelId: null,
    guestName: 'Rahul Sharma',
    guestPhone: '+919876543210',
    guestCount: 2,
    deliveryAddress: null,
    deliveryFee: new Prisma.Decimal('0.00'),
    aggregatorOrderId: null,
    aggregatorPlatform: null,
    subtotal: new Prisma.Decimal('500.00'),
    discountAmount: new Prisma.Decimal('0.00'),
    taxAmount: new Prisma.Decimal('25.00'),
    serviceCharge: new Prisma.Decimal('0.00'),
    roundingAmount: new Prisma.Decimal('0.00'),
    totalAmount: new Prisma.Decimal('525.00'),
    paidAmount: new Prisma.Decimal('0.00'),
    balanceDue: new Prisma.Decimal('525.00'),
    notes: null,
    internalNotes: null,
    confirmedAt: null,
    preparedAt: null,
    servedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    voidedAt: null,
    voidReason: null,
    voidedById: null,
    assignedCaptainId: null,
    cashierId: null,
    createdById: 'mgr-1',
    table: {
      id: TABLE_ID,
      tableNumber: 'T-01',
      displayName: 'Window 2-Top',
      sectionId: SECTION_ID,
    },
    items: [
      {
        id: ITEM_ID,
        orderId: ORDER_ID,
        menuItemId: MENU_ITEM_ID,
        variantId: null,
        categoryId: 'cat-1',
        name: 'Paneer Tikka',
        variantName: null,
        sku: 'PNR-01',
        taxClassCode: 'GST_5',
        quantity: 2,
        unitPrice: new Prisma.Decimal('250.00'),
        taxRate: new Prisma.Decimal('5.00'),
        discountAmount: new Prisma.Decimal('0.00'),
        lineTotal: new Prisma.Decimal('500.00'),
        status: OrderItemStatus.PENDING,
        kotId: null,
        notes: null,
        sortOrder: 0,
        modifiers: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    discounts: [],
    taxLines: [
      {
        id: 'tl-1',
        orderId: ORDER_ID,
        taxLabel: 'CGST',
        taxRate: new Prisma.Decimal('2.50'),
        taxableAmount: new Prisma.Decimal('500.00'),
        taxAmount: new Prisma.Decimal('12.50'),
      },
      {
        id: 'tl-2',
        orderId: ORDER_ID,
        taxLabel: 'SGST',
        taxRate: new Prisma.Decimal('2.50'),
        taxableAmount: new Prisma.Decimal('500.00'),
        taxAmount: new Prisma.Decimal('12.50'),
      },
    ],
    kots: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('OrdersService', () => {
  const actor = makeManager();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

  function setupService(prismaOverrides: Record<string, unknown>, effectivePrice = '250.00') {
    const prisma = {
      outlet: {
        findUnique: vi.fn().mockResolvedValue({
          id: OUTLET_ID,
          businessId: BIZ_ID,
          timezone: 'Asia/Kolkata',
          settings: {
            timezone: 'Asia/Kolkata',
            operationalStatus: OutletOperationalStatus.OPEN,
            preferences: null,
          },
        }),
      },
      ...prismaOverrides,
    };

    const auditLogMock = vi.fn().mockResolvedValue(undefined);
    const auditService = { log: auditLogMock } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;
    const pricingService = {
      resolveEffectivePrice: vi.fn().mockResolvedValue({
        effectivePrice,
        source: 'BUSINESS_DEFAULT',
      }),
    } as unknown as PricingService;
    const taxEngine = new TaxEngineService();
    const discountEngine = new DiscountEngineService(prisma as unknown as PrismaService);
    const eventPublisher = new NoopOrderEventPublisher();

    const service = new OrdersService(
      prisma as unknown as PrismaService,
      auditService,
      tenantAuth,
      pricingService,
      taxEngine,
      discountEngine,
      eventPublisher,
    );

    return { service, prisma, pricingService, auditLogMock };
  }

  it('creates DINE_IN order with sequential ORD-0001 number and marks AVAILABLE table OCCUPIED', async () => {
    const tableUpdate = vi.fn().mockResolvedValue({});
    const orderCreate = vi.fn().mockResolvedValue({ id: ORDER_ID });
    const orderUpdate = vi.fn().mockResolvedValue(
      makeOrderRow({
        subtotal: new Prisma.Decimal('0.00'),
        taxAmount: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('0.00'),
        balanceDue: new Prisma.Decimal('0.00'),
        items: [],
        taxLines: [],
      }),
    );

    const tx = {
      outletOrderSequence: { upsert: vi.fn().mockResolvedValue({ lastOrderSeq: 1 }) },
      order: {
        create: orderCreate,
        findUnique: vi.fn().mockResolvedValue(
          makeOrderRow({
            subtotal: new Prisma.Decimal('0.00'),
            taxAmount: new Prisma.Decimal('0.00'),
            totalAmount: new Prisma.Decimal('0.00'),
            balanceDue: new Prisma.Decimal('0.00'),
            items: [],
            taxLines: [],
          }),
        ),
        update: orderUpdate,
      },
      table: { update: tableUpdate },
      orderItem: { update: vi.fn() },
      orderTaxLine: { deleteMany: vi.fn(), createMany: vi.fn() },
    };

    const { service } = setupService({
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          sectionId: SECTION_ID,
          status: TableStatus.AVAILABLE,
          isActive: true,
          tableNumber: 'T-01',
        }),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const created = await service.createOrder(
      OUTLET_ID,
      { orderType: OrderType.DINE_IN, tableId: TABLE_ID, guestCount: 2 },
      actor,
      meta,
    );

    expect(created.orderNumber).toBe('ORD-0001');
    expect(created.status).toBe(OrderStatus.DRAFT);
    expect(tableUpdate).toHaveBeenCalledWith({
      where: { id: TABLE_ID },
      data: { status: TableStatus.OCCUPIED },
    });
  });

  it('adds menu item with price snapshot and GST recalculation, and blocks adding item to COMPLETED order', async () => {
    const orderItemCreate = vi.fn().mockResolvedValue({ id: ITEM_ID });
    const tx = {
      orderItem: { create: orderItemCreate, update: vi.fn().mockResolvedValue({}) },
      orderTaxLine: {
        deleteMany: vi.fn().mockResolvedValue({}),
        createMany: vi.fn().mockResolvedValue({}),
      },
      order: {
        findUnique: vi.fn().mockResolvedValue(makeOrderRow()),
        update: vi.fn().mockResolvedValue(makeOrderRow()),
      },
    };

    const { service } = setupService(
      {
        order: {
          findUnique: vi
            .fn()
            .mockResolvedValueOnce(
              makeOrderRow({ items: [], subtotal: new Prisma.Decimal('0.00') }),
            )
            .mockResolvedValueOnce(makeOrderRow({ status: OrderStatus.COMPLETED })),
        },
        menuItem: {
          findFirst: vi.fn().mockResolvedValue({
            id: MENU_ITEM_ID,
            businessId: BIZ_ID,
            categoryId: 'cat-1',
            name: 'Paneer Tikka',
            sku: 'PNR-01',
            basePrice: new Prisma.Decimal('250.00'),
            taxClassCode: 'GST_5',
            status: MenuRecordStatus.ACTIVE,
            variants: [],
            modifierLinks: [],
          }),
        },
        outletMenuItem: { findUnique: vi.fn().mockResolvedValue(null) },
        menuAvailability: {
          findFirst: vi.fn().mockResolvedValue({
            isManuallyEnabled: true,
            stockStatus: MenuStockStatus.IN_STOCK,
          }),
        },
        $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
      },
      '250.00',
    );

    const added = await service.addOrderItem(
      ORDER_ID,
      { menuItemId: MENU_ITEM_ID, quantity: 2 },
      actor,
      meta,
    );

    const createCallArg = orderItemCreate.mock.calls[0]?.[0] as {
      data: { name: string; unitPrice: Prisma.Decimal };
    };
    expect(createCallArg.data.name).toBe('Paneer Tikka');
    expect(createCallArg.data.unitPrice).toEqual(new Prisma.Decimal('250.00'));
    expect(added.totalAmount).toBe('525.00');

    await expect(
      service.addOrderItem(ORDER_ID, { menuItemId: MENU_ITEM_ID, quantity: 1 }, actor, meta),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks removing item once sent to kitchen (kotId set) and allows completing SERVED order releasing table', async () => {
    const tableUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      order: {
        update: vi.fn().mockResolvedValue(makeOrderRow({ status: OrderStatus.COMPLETED })),
        count: vi.fn().mockResolvedValue(0),
      },
      table: {
        findUnique: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.OCCUPIED,
          tableNumber: 'T-01',
        }),
        update: tableUpdate,
      },
    };

    const { service } = setupService({
      order: {
        findUnique: vi.fn().mockResolvedValue(
          makeOrderRow({
            status: OrderStatus.CONFIRMED,
            items: [
              {
                ...makeOrderRow().items[0],
                status: OrderItemStatus.SENT_TO_KITCHEN,
                kotId: 'kot-1',
              },
            ],
          }),
        ),
        findFirst: vi.fn().mockResolvedValue(makeOrderRow({ status: OrderStatus.SERVED })),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    await expect(service.removeOrderItem(ORDER_ID, ITEM_ID, actor, meta)).rejects.toThrow(
      BadRequestException,
    );

    const completed = await service.completeOrder(OUTLET_ID, ORDER_ID, {}, actor, meta);
    expect(completed.status).toBe(OrderStatus.COMPLETED);
    expect(tableUpdate).toHaveBeenCalledWith({
      where: { id: TABLE_ID },
      data: { status: TableStatus.CLEANING },
    });
  });

  it('blocks voiding an already VOIDED order and writes audit entry on first void', async () => {
    const tx = {
      kot: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      order: {
        update: vi
          .fn()
          .mockResolvedValue(
            makeOrderRow({ status: OrderStatus.VOIDED, voidReason: 'Wrong punch' }),
          ),
        count: vi.fn().mockResolvedValue(0),
      },
      table: {
        findUnique: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.OCCUPIED,
          tableNumber: 'T-01',
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    };

    const { service, auditLogMock } = setupService({
      order: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(makeOrderRow({ status: OrderStatus.CONFIRMED }))
          .mockResolvedValueOnce(makeOrderRow({ status: OrderStatus.VOIDED })),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const voided = await service.voidOrder(
      OUTLET_ID,
      ORDER_ID,
      { reason: 'Wrong punch' },
      actor,
      meta,
    );
    expect(voided.status).toBe(OrderStatus.VOIDED);
    const auditPayload = auditLogMock.mock.calls[0]?.[0] as {
      action: string;
      targetId: string;
    };
    expect(auditPayload).toMatchObject({
      action: 'order.voided',
      targetId: ORDER_ID,
    });

    await expect(
      service.voidOrder(OUTLET_ID, ORDER_ID, { reason: 'Retry' }, actor, meta),
    ).rejects.toThrow(ConflictException);
  });
});
