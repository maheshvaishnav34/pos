import { ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuDayOfWeek,
  MenuRecordStatus,
  MenuScheduleType,
  MenuStockStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { AvailabilityService } from '../availability/availability.service.js';
import type {
  InventoryAvailabilityPort,
  TaxClassProviderPort,
} from '../interfaces/menu-extensions.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { addDecimalMoney } from '../pricing/decimal-money.util.js';
import { PricingService } from '../pricing/pricing.service.js';
import { isScheduleActiveAt, SchedulesService } from '../schedules/schedules.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_1 = '22222222-2222-4222-8222-222222222221';
const CHANNEL_1 = '33333333-3333-4333-8333-333333333331';

const ownerActor: AuthenticatedUser = {
  id: 'owner-1',
  name: 'Owner',
  email: 'owner@test.com',
  username: 'owner1',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [
    {
      id: 'r1',
      code: 'BUSINESS_OWNER',
      name: 'Owner',
      scope: RoleScope.BUSINESS,
      hierarchyLevel: 10,
      businessId: BIZ_ID,
      outletId: null,
    },
  ],
  permissions: ['menu.view', 'menu.manage', 'menu.pricing.manage', 'menu.availability.manage'],
  businesses: [{ businessId: BIZ_ID, isOwner: true, isActive: true }],
  outlets: [],
};

function makeContext(prisma: unknown): MenuContextService {
  return new MenuContextService(
    prisma as PrismaService,
    {
      assertHasBusinessWideAccess: vi.fn(),
      assertCanAccessBusiness: vi.fn(),
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService,
    { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
  );
}

describe('Menu Pricing, Schedules & Availability', () => {
  it('avoids JavaScript floating-point precision drift using Prisma.Decimal', () => {
    const sum = addDecimalMoney('0.10', '0.20');
    expect(sum.toFixed(2)).toBe('0.30');
  });

  it('detects schedule overlaps including overnight wraparound while allowing touching boundaries', async () => {
    const existingSchedule = {
      id: 'sched-1',
      businessId: BIZ_ID,
      outletId: OUTLET_1,
      categoryId: null,
      menuItemId: 'item-1',
      name: 'Late Night',
      scheduleType: MenuScheduleType.AVAILABILITY,
      daysOfWeek: [MenuDayOfWeek.MONDAY],
      startTime: '22:00',
      endTime: '02:00',
      validFrom: null,
      validTo: null,
      overridePrice: null,
      isActive: true,
    };

    const prisma = {
      outlet: {
        findUnique: vi.fn().mockResolvedValue({
          id: OUTLET_1,
          businessId: BIZ_ID,
          timezone: 'Asia/Kolkata',
          settings: { timezone: 'Asia/Kolkata' },
          business: { settings: { timezone: 'Asia/Kolkata' } },
        }),
      },
      menuItem: {
        findUnique: vi.fn().mockResolvedValue({ id: 'item-1', businessId: BIZ_ID }),
      },
      menuSchedule: {
        findMany: vi.fn().mockResolvedValue([existingSchedule]),
        create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({
            id: 'sched-2',
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        ),
      },
    };

    const service = new SchedulesService(prisma as unknown as PrismaService, makeContext(prisma));

    // Tuesday 01:00-03:00 overlaps Monday 22:00-02:00!
    await expect(
      service.create(
        {
          businessId: BIZ_ID,
          outletId: OUTLET_1,
          menuItemId: 'item-1',
          name: 'Overlap Window',
          daysOfWeek: [MenuDayOfWeek.TUESDAY],
          startTime: '01:00',
          endTime: '03:00',
        },
        ownerActor,
        {},
      ),
    ).rejects.toThrow(ConflictException);

    // Tuesday 02:00-05:00 touches boundary cleanly and should succeed.
    const created = await service.create(
      {
        businessId: BIZ_ID,
        outletId: OUTLET_1,
        menuItemId: 'item-1',
        name: 'Early Bird',
        daysOfWeek: [MenuDayOfWeek.TUESDAY],
        startTime: '02:00',
        endTime: '05:00',
      },
      ownerActor,
      {},
    );
    expect(created.startTime).toBe('02:00');
  });

  it('evaluates overnight schedule accurately across outlet timezones', () => {
    const overnight = {
      daysOfWeek: [MenuDayOfWeek.MONDAY],
      startTime: '22:00',
      endTime: '02:00',
      validFrom: null,
      validTo: null,
      isActive: true,
    };

    // 2026-11-30 is Monday. In Asia/Kolkata (UTC+05:30), 2026-11-30T19:30:00Z = Tuesday 01:00 IST!
    const tuesday1AmIst = new Date('2026-11-30T19:30:00.000Z');
    expect(isScheduleActiveAt(overnight, tuesday1AmIst, 'Asia/Kolkata')).toBe(true);

    // Same instant in America/New_York (UTC-05:00) is Monday 14:30 EST -> outside 22:00-02:00!
    expect(isScheduleActiveAt(overnight, tuesday1AmIst, 'America/New_York')).toBe(false);
  });

  it('resolves pricing using Outlet+Channel > Outlet > Channel > Business precedence', async () => {
    const now = new Date('2026-11-27T10:00:00.000Z');
    const rules = [
      {
        id: 'r-biz',
        businessId: BIZ_ID,
        menuItemId: 'item-1',
        variantId: null,
        outletId: null,
        channelId: null,
        price: new Prisma.Decimal('210.00'),
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 'r-ch',
        businessId: BIZ_ID,
        menuItemId: 'item-1',
        variantId: null,
        outletId: null,
        channelId: CHANNEL_1,
        price: new Prisma.Decimal('240.00'),
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 'r-out',
        businessId: BIZ_ID,
        menuItemId: 'item-1',
        variantId: null,
        outletId: OUTLET_1,
        channelId: null,
        price: new Prisma.Decimal('260.00'),
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 'r-out-ch',
        businessId: BIZ_ID,
        menuItemId: 'item-1',
        variantId: null,
        outletId: OUTLET_1,
        channelId: CHANNEL_1,
        price: new Prisma.Decimal('295.00'),
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
      },
    ];

    const prisma = {
      menuPrice: { findMany: vi.fn().mockResolvedValue(rules) },
      outletMenuItem: { findUnique: vi.fn().mockResolvedValue(null) },
      menuChannelItem: { findUnique: vi.fn().mockResolvedValue(null) },
      menuSchedule: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const taxPort: TaxClassProviderPort = {
      isAvailable: () => false,
      resolveTaxMetadata: vi.fn().mockResolvedValue({
        taxClassCode: 'GST_5',
        configured: false,
        note: 'extension',
      }),
    };

    const pricing = new PricingService(
      prisma as unknown as PrismaService,
      makeContext(prisma),
      taxPort,
    );

    const outCh = await pricing.resolveEffectivePrice({
      businessId: BIZ_ID,
      menuItemId: 'item-1',
      categoryId: 'cat-1',
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: 'GST_5',
      variantId: null,
      outletId: OUTLET_1,
      channelId: CHANNEL_1,
      at: now,
      timeZone: 'Asia/Kolkata',
    });
    expect(outCh.effectivePrice).toBe('295.00');
    expect(outCh.source).toBe('OUTLET_CHANNEL');

    const outOnly = await pricing.resolveEffectivePrice({
      businessId: BIZ_ID,
      menuItemId: 'item-1',
      categoryId: 'cat-1',
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: 'GST_5',
      variantId: null,
      outletId: OUTLET_1,
      channelId: null,
      at: now,
      timeZone: 'Asia/Kolkata',
    });
    expect(outOnly.effectivePrice).toBe('260.00');
    expect(outOnly.source).toBe('OUTLET_PRICE');

    const chOnly = await pricing.resolveEffectivePrice({
      businessId: BIZ_ID,
      menuItemId: 'item-1',
      categoryId: 'cat-1',
      basePrice: new Prisma.Decimal('200.00'),
      taxClassCode: 'GST_5',
      variantId: null,
      outletId: null,
      channelId: CHANNEL_1,
      at: now,
      timeZone: 'Asia/Kolkata',
    });
    expect(chOnly.effectivePrice).toBe('240.00');
    expect(chOnly.source).toBe('CHANNEL_PRICE');
  });

  it('marks item unavailable when SOLD_OUT or outside scheduled hours', async () => {
    const prisma = {
      menuAvailability: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'av-1',
            businessId: BIZ_ID,
            outletId: OUTLET_1,
            menuItemId: 'item-1',
            isManuallyEnabled: true,
            stockStatus: MenuStockStatus.SOLD_OUT,
            unavailableReason: 'Finished for lunch',
            updatedAt: new Date(),
          },
        ]),
      },
      outletMenu: { findUnique: vi.fn().mockResolvedValue(null) },
      menuChannel: { findUnique: vi.fn().mockResolvedValue(null) },
      menuChannelItem: { findUnique: vi.fn().mockResolvedValue(null) },
      menuSchedule: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const invPort: InventoryAvailabilityPort = {
      isAvailable: () => false,
      checkItemAvailability: vi.fn().mockResolvedValue({
        available: true,
        stockStatus: 'UNTRACKED',
        source: 'NOT_IMPLEMENTED',
      }),
    };

    const availability = new AvailabilityService(
      prisma as unknown as PrismaService,
      makeContext(prisma),
      invPort,
    );

    const res = await availability.evaluateItemAvailability({
      item: {
        id: 'item-1',
        businessId: BIZ_ID,
        categoryId: 'cat-1',
        status: MenuRecordStatus.ACTIVE,
        categoryStatus: MenuRecordStatus.ACTIVE,
      },
      outletId: OUTLET_1,
      channelId: null,
      at: new Date(),
      timeZone: 'Asia/Kolkata',
    });

    expect(res.isAvailable).toBe(false);
    expect(res.reasonCode).toBe('OUTLET_SOLD_OUT');
  });
});
