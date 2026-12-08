import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { OrderStatus, Prisma, RoleScope, UserStatus } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { SalesReportService } from '../sales/sales-report.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';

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
    permissions: ['reports.sales'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('SalesReportService', () => {
  it('aggregates completed order totals with Decimal precision and excludes cancelled/voided sales', async () => {
    const prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'o1',
            status: OrderStatus.COMPLETED,
            subtotal: new Prisma.Decimal('200.00'),
            discountAmount: new Prisma.Decimal('20.00'),
            taxAmount: new Prisma.Decimal('9.00'),
            serviceCharge: new Prisma.Decimal('0.00'),
            roundingAmount: new Prisma.Decimal('0.00'),
            deliveryFee: new Prisma.Decimal('0.00'),
            totalAmount: new Prisma.Decimal('189.00'),
            paidAmount: new Prisma.Decimal('189.00'),
            guestCount: 2,
          },
          {
            id: 'o2',
            status: OrderStatus.COMPLETED,
            subtotal: new Prisma.Decimal('300.00'),
            discountAmount: new Prisma.Decimal('0.00'),
            taxAmount: new Prisma.Decimal('15.00'),
            serviceCharge: new Prisma.Decimal('0.00'),
            roundingAmount: new Prisma.Decimal('0.00'),
            deliveryFee: new Prisma.Decimal('0.00'),
            totalAmount: new Prisma.Decimal('315.00'),
            paidAmount: new Prisma.Decimal('315.00'),
            guestCount: 3,
          },
          {
            id: 'o3',
            status: OrderStatus.CANCELLED,
            subtotal: new Prisma.Decimal('500.00'),
            discountAmount: new Prisma.Decimal('0.00'),
            taxAmount: new Prisma.Decimal('25.00'),
            serviceCharge: new Prisma.Decimal('0.00'),
            roundingAmount: new Prisma.Decimal('0.00'),
            deliveryFee: new Prisma.Decimal('0.00'),
            totalAmount: new Prisma.Decimal('525.00'),
            paidAmount: new Prisma.Decimal('0.00'),
            guestCount: 4,
          },
        ]),
      },
    };

    const service = new SalesReportService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
    );

    const summary = await service.getSummary(OUTLET_ID, '2026-11-01', '2026-11-30', makeActor());

    expect(summary.totalOrders).toBe(3);
    expect(summary.completedOrdersCount).toBe(2);
    expect(summary.cancelledOrdersCount).toBe(1);
    expect(summary.grossSubtotal).toBe('500.00');
    expect(summary.totalDiscount).toBe('20.00');
    expect(summary.totalTax).toBe('24.00');
    expect(summary.netSales).toBe('504.00');
    expect(summary.averageOrderValue).toBe('252.00');
    expect(summary.totalGuests).toBe(5);
  });

  it('rejects requests when from > to', async () => {
    const prisma = { order: { findMany: vi.fn() } };
    const service = new SalesReportService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
    );

    await expect(
      service.getSummary(OUTLET_ID, '2026-11-30', '2026-11-01', makeActor()),
    ).rejects.toThrow(BadRequestException);
  });
});
