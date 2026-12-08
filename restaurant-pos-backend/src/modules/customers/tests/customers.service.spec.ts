import { ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  ConsentChannel,
  CustomerStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { CustomersService } from '../customers/customers.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const CUST_ID = '22222222-2222-4222-8222-222222222222';
const META = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

function makeActor(): AuthenticatedUser {
  return {
    id: 'mgr-1',
    name: 'Manager',
    email: 'mgr@test.com',
    username: 'mgr1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 30,
    roles: [
      {
        id: 'role-mgr',
        code: 'ADMIN',
        name: 'Business Administrator',
        scope: RoleScope.BUSINESS,
        hierarchyLevel: 20,
        businessId: BIZ_ID,
        outletId: null,
      },
    ],
    permissions: ['customers.view', 'customers.manage', 'customers.export'],
    businesses: [{ businessId: BIZ_ID, isOwner: true, isActive: true }],
    outlets: [],
  };
}

function buildService() {
  const tx = {
    customer: {
      create: vi.fn(),
    },
  };

  const prisma = {
    business: {
      findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }),
    },
    customer: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    loyaltyTier: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const tenantAuth = {
    assertCanAccessBusiness: vi.fn(),
  };

  const auditService = {
    log: vi.fn().mockResolvedValue(undefined),
  };

  const service = new CustomersService(
    prisma as unknown as PrismaService,
    tenantAuth as unknown as TenantAuthorizationService,
    auditService as unknown as AuditService,
  );

  return { service, prisma, tx, auditService };
}

describe('CustomersService', () => {
  it('throws ConflictException when registering duplicate phone in same business', async () => {
    const { service, prisma } = buildService();
    prisma.customer.findFirst.mockResolvedValue({ id: CUST_ID });

    await expect(
      service.create(
        BIZ_ID,
        {
          name: 'Duplicate Guest',
          phone: '+919876543210',
        },
        makeActor(),
        META,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('creates customer and flags ungranted consent channels as false', async () => {
    const { service, prisma, tx } = buildService();
    prisma.customer.findFirst.mockResolvedValue(null);
    const now = new Date();
    tx.customer.create.mockResolvedValue({
      id: CUST_ID,
      businessId: BIZ_ID,
      name: 'Ananya',
      phone: '+919876543210',
      email: 'ananya@test.com',
      dateOfBirth: null,
      anniversary: null,
      status: CustomerStatus.ACTIVE,
      loyaltyPoints: new Prisma.Decimal('0.00'),
      loyaltyTier: null,
      totalVisits: 0,
      totalSpend: new Prisma.Decimal('0.00'),
      lastVisitAt: null,
      firstVisitAt: null,
      referredById: null,
      referralCode: 'REF-1234ABCD',
      notes: null,
      consents: [
        {
          channel: ConsentChannel.SMS,
          isGranted: true,
          grantedAt: now,
          revokedAt: null,
          consentSource: 'POS',
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const profile = await service.create(
      BIZ_ID,
      {
        name: 'Ananya',
        phone: '+919876543210',
        email: 'ananya@test.com',
        consents: [{ channel: ConsentChannel.SMS, isGranted: true, consentSource: 'POS' }],
      },
      makeActor(),
      META,
    );

    expect(profile.channelConsents.SMS).toBe(true);
    expect(profile.channelConsents.MARKETING).toBe(false);
    expect(profile.channelConsents.EMAIL).toBe(false);
    expect(profile.loyaltyPoints).toBe('0.00');
  });

  it('excludes customers with active MARKETING suppression on export', async () => {
    const { service, prisma } = buildService();
    const now = new Date();
    const baseRecord = {
      businessId: BIZ_ID,
      email: null,
      dateOfBirth: null,
      anniversary: null,
      status: CustomerStatus.ACTIVE,
      loyaltyPoints: new Prisma.Decimal('10.00'),
      loyaltyTier: null,
      totalVisits: 1,
      totalSpend: new Prisma.Decimal('100.00'),
      lastVisitAt: now,
      firstVisitAt: now,
      referredById: null,
      notes: null,
      createdAt: now,
      updatedAt: now,
    };

    prisma.customer.findMany.mockResolvedValue([
      {
        ...baseRecord,
        id: 'c-1',
        name: 'Opted In',
        phone: '+911111111111',
        referralCode: 'REF-OPTIN',
        consents: [
          {
            channel: ConsentChannel.MARKETING,
            isGranted: true,
            grantedAt: now,
            revokedAt: null,
            consentSource: 'API',
          },
        ],
      },
      {
        ...baseRecord,
        id: 'c-2',
        name: 'Suppressed',
        phone: '+912222222222',
        referralCode: 'REF-SUPP',
        consents: [
          {
            channel: ConsentChannel.MARKETING,
            isGranted: false,
            grantedAt: null,
            revokedAt: now,
            consentSource: 'API',
          },
        ],
      },
    ]);

    const result = await service.exportCustomers(BIZ_ID, makeActor(), META);

    expect(result.totalMatched).toBe(2);
    expect(result.exportedCount).toBe(1);
    expect(result.excludedCount).toBe(1);
    expect(result.items[0].id).toBe('c-1');
  });
});
