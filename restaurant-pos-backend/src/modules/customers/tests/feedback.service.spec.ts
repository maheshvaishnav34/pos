import { ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  FeedbackRating,
  FeedbackStatus,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { FeedbackService } from '../feedback/feedback.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const FB_ID = '33333333-3333-4333-8333-333333333333';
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
        code: 'MANAGER',
        name: 'Outlet Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['feedback.view', 'feedback.respond'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('FeedbackService', () => {
  it('submits OPEN feedback and resolves it with response notes', async () => {
    const prisma = {
      outlet: { findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }) },
      customerFeedback: {
        create: vi.fn().mockResolvedValue({
          id: FB_ID,
          businessId: BIZ_ID,
          outletId: OUTLET_ID,
          rating: FeedbackRating.FOUR,
          comment: 'Very good',
          status: FeedbackStatus.OPEN,
          source: 'QR',
        }),
        findUnique: vi.fn().mockResolvedValue({
          id: FB_ID,
          businessId: BIZ_ID,
          outletId: OUTLET_ID,
          status: FeedbackStatus.OPEN,
          resolvedAt: null,
        }),
        update: vi.fn().mockResolvedValue({
          id: FB_ID,
          status: FeedbackStatus.RESOLVED,
          responseNotes: 'Thank you for visiting!',
        }),
      },
    };

    const service = new FeedbackService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );

    const created = await service.create(
      OUTLET_ID,
      { rating: FeedbackRating.FOUR, comment: 'Very good', source: 'QR' },
      makeActor(),
      META,
    );
    expect(created.status).toBe(FeedbackStatus.OPEN);

    const resolved = await service.respond(
      FB_ID,
      { status: FeedbackStatus.RESOLVED, responseNotes: 'Thank you for visiting!' },
      makeActor(),
      META,
    );
    expect(resolved.status).toBe(FeedbackStatus.RESOLVED);
  });

  it('rejects response to already CLOSED feedback ticket', async () => {
    const prisma = {
      customerFeedback: {
        findUnique: vi.fn().mockResolvedValue({
          id: FB_ID,
          businessId: BIZ_ID,
          outletId: OUTLET_ID,
          status: FeedbackStatus.CLOSED,
        }),
      },
    };

    const service = new FeedbackService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );

    await expect(
      service.respond(FB_ID, { responseNotes: 'Late reply' }, makeActor(), META),
    ).rejects.toThrow(ConflictException);
  });
});
