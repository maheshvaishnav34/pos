import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  KotStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { KotService } from '../kot/kot.service.js';
import { NoopOrderEventPublisher } from '../providers/noop-order-event-publisher.provider.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '55555555-5555-4555-8555-555555555555';
const KOT_ID = '77777777-7777-4777-8777-777777777777';
const ITEM_ID = '66666666-6666-4666-8666-666666666666';

const now = new Date('2026-11-28T10:00:00.000Z');

function makeChef(): AuthenticatedUser {
  return {
    id: 'chef-1',
    name: 'Head Chef',
    email: 'chef@test.com',
    username: 'chef1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 40,
    roles: [
      {
        id: 'role-chef',
        code: 'HEAD_CHEF',
        name: 'Head Chef',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 40,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['orders.view', 'kitchen.view_kot', 'kitchen.manage_kot'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

function makeKotRow(overrides: Record<string, unknown> = {}) {
  return {
    id: KOT_ID,
    orderId: ORDER_ID,
    outletId: OUTLET_ID,
    kotNumber: 'KOT-0001',
    status: KotStatus.SENT,
    stationCode: 'TANDOOR',
    sentAt: now,
    acceptedAt: null,
    preparedAt: null,
    readyAt: null,
    bumpedAt: null,
    rejectedAt: null,
    rejectReason: null,
    refiredFromKotId: null,
    createdById: 'chef-1',
    order: {
      id: ORDER_ID,
      businessId: BIZ_ID,
      outletId: OUTLET_ID,
      orderNumber: 'ORD-0001',
      orderType: OrderType.DINE_IN,
      status: OrderStatus.CONFIRMED,
      tableId: 'tbl-1',
      table: { tableNumber: 'T-01' },
    },
    items: [
      {
        id: ITEM_ID,
        menuItemId: 'mi-1',
        categoryId: 'cat-1',
        name: 'Paneer Tikka',
        variantName: null,
        quantity: 2,
        status: OrderItemStatus.SENT_TO_KITCHEN,
        notes: null,
        modifiers: [],
      },
    ],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('KotService', () => {
  const actor = makeChef();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-kot-1' };

  function createService(prismaOverride: Record<string, unknown>) {
    const prisma = { ...prismaOverride } as unknown as PrismaService;
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;
    const eventPublisher = new NoopOrderEventPublisher();

    return {
      service: new KotService(prisma, auditService, tenantAuth, eventPublisher),
    };
  }

  it('sends KOT with sequential KOT-0001 and blocks sending when no pending items remain', async () => {
    const tx = {
      outletOrderSequence: { upsert: vi.fn().mockResolvedValue({ lastKotSeq: 1 }) },
      kot: {
        create: vi.fn().mockResolvedValue({ id: KOT_ID }),
        findUniqueOrThrow: vi.fn().mockResolvedValue(makeKotRow()),
      },
      orderItem: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: { update: vi.fn().mockResolvedValue({}) },
    };

    const { service } = createService({
      order: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: ORDER_ID,
            businessId: BIZ_ID,
            outletId: OUTLET_ID,
            status: OrderStatus.DRAFT,
            confirmedAt: null,
            items: [{ id: ITEM_ID, status: OrderItemStatus.PENDING, kotId: null }],
          })
          .mockResolvedValueOnce({
            id: ORDER_ID,
            businessId: BIZ_ID,
            outletId: OUTLET_ID,
            status: OrderStatus.CONFIRMED,
            items: [{ id: ITEM_ID, status: OrderItemStatus.SENT_TO_KITCHEN, kotId: KOT_ID }],
          }),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const sent = await service.sendKot(ORDER_ID, { stationCode: 'TANDOOR' }, actor, meta);
    expect(sent.kotNumber).toBe('KOT-0001');
    expect(sent.status).toBe(KotStatus.SENT);

    await expect(service.sendKot(ORDER_ID, {}, actor, meta)).rejects.toThrow(BadRequestException);
  });

  it('automatically promotes Order to READY only when all non-rejected KOTs on the order are READY', async () => {
    const orderUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      orderItem: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      kot: {
        update: vi.fn().mockResolvedValue(makeKotRow({ status: KotStatus.READY, readyAt: now })),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            { id: KOT_ID, status: KotStatus.READY },
            { id: 'kot-2', status: KotStatus.PREPARING },
          ])
          .mockResolvedValueOnce([
            { id: KOT_ID, status: KotStatus.READY },
            { id: 'kot-2', status: KotStatus.READY },
          ]),
      },
      order: { update: orderUpdate },
    };

    const { service } = createService({
      kot: {
        findUnique: vi.fn().mockResolvedValue(makeKotRow({ status: KotStatus.PREPARING })),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    // First KOT ready while kot-2 still PREPARING => order should NOT move to READY yet
    await service.markKotReady(KOT_ID, actor, meta);
    expect(orderUpdate).not.toHaveBeenCalled();

    // Second check where all KOTs are READY => order MUST promote to READY
    await service.markKotReady(KOT_ID, actor, meta);
    const callArg = orderUpdate.mock.calls[0]?.[0] as {
      where: { id: string };
      data: { status: OrderStatus };
    };
    expect(callArg.where).toEqual({ id: ORDER_ID });
    expect(callArg.data.status).toBe(OrderStatus.READY);
  });

  it('supports rejectKot -> refireKot generating KOT-0002 referencing original ticket', async () => {
    const newKotId = '88888888-8888-4888-8888-888888888888';
    const tx = {
      outletOrderSequence: { upsert: vi.fn().mockResolvedValue({ lastKotSeq: 2 }) },
      kot: {
        create: vi.fn().mockResolvedValue({ id: newKotId }),
        findUniqueOrThrow: vi.fn().mockResolvedValue(
          makeKotRow({
            id: newKotId,
            kotNumber: 'KOT-0002',
            refiredFromKotId: KOT_ID,
            status: KotStatus.SENT,
          }),
        ),
      },
      orderItem: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };

    const { service } = createService({
      kot: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(makeKotRow({ status: KotStatus.REJECTED }))
          .mockResolvedValueOnce(makeKotRow({ status: KotStatus.SENT })),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const refired = await service.refireKot(KOT_ID, {}, actor, meta);
    expect(refired.kotNumber).toBe('KOT-0002');
    expect(refired.refiredFromKotId).toBe(KOT_ID);

    // Non-rejected KOT cannot be refired
    await expect(service.refireKot(KOT_ID, {}, actor, meta)).rejects.toThrow(ConflictException);
  });
});
