import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuImportStatus,
  MenuPublishOutletStatus,
  MenuPublishStatus,
  MenuRecordStatus,
  MenuVersionStatus,
  OutletStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { serializeCsv } from '../imports/csv.util.js';
import { MenuImportService } from '../imports/menu-import.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { MenuPublishMergePolicy } from '../versioning/dto/versioning.dto.js';
import { MenuPublishService } from '../versioning/menu-publish.service.js';
import { VersioningService } from '../versioning/versioning.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_A = '22222222-2222-4222-8222-222222222221';
const OUTLET_B = '22222222-2222-4222-8222-222222222222';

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
  permissions: ['menu.view', 'menu.manage', 'menu.publish'],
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

describe('Menu CSV Import/Export, Versioning & HO Publishing', () => {
  it('escapes formula injection prefixes cleanly during CSV export', () => {
    const csv = serializeCsv(['name', 'basePrice'], [['=CMD("calc")', '199.00']]);
    expect(csv).toContain("'=CMD");
  });

  it('detects row errors and duplicate SKUs in CSV preview and rolls back partial commit failures', async () => {
    const prisma = {
      business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }) },
      menuItem: {
        findMany: vi.fn().mockResolvedValue([{ sku: 'EXIST-1', barcode: null }]),
      },
      menuItemVariant: { findMany: vi.fn().mockResolvedValue([]) },
      menuImportJob: {
        create: vi
          .fn()
          .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({ id: 'job-1', ...data }),
          ),
        findUnique: vi.fn().mockResolvedValue({
          id: 'job-1',
          businessId: BIZ_ID,
          status: MenuImportStatus.PREVIEWED,
          errorRows: 1,
          errors: [{ rowNumber: 2, field: 'sku', message: 'Duplicate SKU' }],
          parsedPayload: [
            {
              rowNumber: 3,
              categoryName: 'Mains',
              name: 'Dal Tadka',
              description: null,
              sku: 'NEW-1',
              shortCode: null,
              barcode: null,
              itemType: 'VEG',
              basePrice: '180.00',
              taxClassCode: null,
              sortOrder: 0,
              status: MenuRecordStatus.ACTIVE,
              variantName: null,
              variantSku: null,
              variantPrice: null,
            },
          ],
        }),
        update: vi.fn().mockResolvedValue({ id: 'job-1', status: MenuImportStatus.FAILED }),
      },
      $transaction: vi.fn().mockRejectedValue(new Error('Simulated mid-transaction failure')),
    };

    const importService = new MenuImportService(
      prisma as unknown as PrismaService,
      createContextOrMake(prisma),
    );

    const preview = await importService.preview(
      {
        businessId: BIZ_ID,
        csvContent: [
          'category,name,sku,basePrice,itemType',
          'Starters,Bad Price Item,NEW-A,-50,VEG',
          'Starters,Existing SKU,EXIST-1,100.00,VEG',
          'Mains,Duplicate Row 1,DUP-1,150.00,VEG',
          'Mains,Duplicate Row 2,DUP-1,160.00,VEG',
          'Mains,Valid Item,OK-1,199.00,VEG',
        ].join('\n'),
      },
      undefined,
      ownerActor,
      {},
    );

    expect(preview.totalRows).toBe(5);
    expect(preview.validRows).toBe(2); // Duplicate Row 1 + Valid Item
    expect(preview.errorRows).toBe(3);
    expect(preview.canCommit).toBe(false);

    await expect(
      importService.commit({ importJobId: 'job-1', skipErrors: false }, ownerActor, {}),
    ).rejects.toThrow(BadRequestException);

    // If skippedErrors=true fails inside $transaction, status transitions to FAILED atomically
    await expect(
      importService.commit({ importJobId: 'job-1', skipErrors: true }, ownerActor, {}),
    ).rejects.toThrow('Simulated mid-transaction failure');
    const updateArg = prisma.menuImportJob.update.mock.calls[0]?.[0] as {
      data?: { status?: MenuImportStatus };
    };
    expect(updateArg?.data?.status).toBe(MenuImportStatus.FAILED);
  });

  it('preserves outlet overrides when publishing HO menu with PRESERVE_OVERRIDES and handles partial failure retry', async () => {
    const v1Snapshot = {
      capturedAt: new Date().toISOString(),
      categories: [
        {
          id: 'cat-1',
          parentId: null,
          name: 'Starters',
          description: null,
          image: null,
          sortOrder: 0,
          status: MenuRecordStatus.ACTIVE,
        },
      ],
      items: [
        {
          id: 'item-1',
          categoryId: 'cat-1',
          name: 'Paneer Tikka',
          description: null,
          image: null,
          sku: 'PNR-1',
          shortCode: null,
          barcode: null,
          itemType: 'VEG',
          basePrice: '250.00',
          taxClassCode: null,
          sortOrder: 0,
          status: MenuRecordStatus.ACTIVE,
          variants: [],
        },
        {
          id: 'item-2',
          categoryId: 'cat-1',
          name: 'Hara Bhara Kabab',
          description: null,
          image: null,
          sku: 'HBK-1',
          shortCode: null,
          barcode: null,
          itemType: 'VEG',
          basePrice: '200.00',
          taxClassCode: null,
          sortOrder: 1,
          status: MenuRecordStatus.ACTIVE,
          variants: [],
        },
      ],
      modifierGroups: [],
      itemModifierLinks: [],
      combos: [],
      channels: [],
    };

    const upsertResults: Array<Record<string, unknown>> = [];
    let currentOutletStatusA: OutletStatus = OutletStatus.ACTIVE;

    const prisma = {
      business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }) },
      outlet: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: OUTLET_A,
            businessId: BIZ_ID,
            name: 'City Center',
            code: 'CC1',
            status: OutletStatus.ACTIVE,
          },
          {
            id: OUTLET_B,
            businessId: BIZ_ID,
            name: 'Closed Airport',
            code: 'AP1',
            status: OutletStatus.INACTIVE,
          },
        ]),
      },
      menuVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'ver-1',
          businessId: BIZ_ID,
          versionNumber: 1,
          status: MenuVersionStatus.PUBLISHED,
          snapshot: v1Snapshot,
        }),
      },
      menuPublishJob: {
        create: vi.fn().mockResolvedValue({
          id: 'pub-1',
          businessId: BIZ_ID,
          versionId: 'ver-1',
          mergePolicy: MenuPublishMergePolicy.PRESERVE_OVERRIDES,
          status: MenuPublishStatus.IN_PROGRESS,
          totalOutlets: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        findUnique: vi.fn().mockImplementation(() =>
          Promise.resolve({
            id: 'pub-1',
            businessId: BIZ_ID,
            versionId: 'ver-1',
            mergePolicy: MenuPublishMergePolicy.PRESERVE_OVERRIDES,
            totalOutlets: 2,
            version: { versionNumber: 1, snapshot: v1Snapshot },
            outletResults: upsertResults.map((r) => ({
              ...r,
              outlet: {
                id: r.outletId,
                name: r.outletId === OUTLET_A ? 'City Center' : 'Airport Branch',
                status: currentOutletStatusA,
              },
            })),
          }),
        ),
        update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({
            id: 'pub-1',
            businessId: BIZ_ID,
            versionId: 'ver-1',
            mergePolicy: MenuPublishMergePolicy.PRESERVE_OVERRIDES,
            totalOutlets: 2,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        ),
      },
      menuPublishOutletResult: {
        upsert: vi.fn().mockImplementation(({ create }: { create: Record<string, unknown> }) => {
          const idx = upsertResults.findIndex((x) => x.outletId === create.outletId);
          if (idx >= 0) {
            upsertResults[idx] = create;
          } else {
            upsertResults.push(create);
          }
          return Promise.resolve(create);
        }),
      },
      $transaction: vi.fn().mockImplementation((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          outletMenu: {
            upsert: vi.fn().mockResolvedValue({ id: 'om-a' }),
          },
          outletMenuCategory: {
            findUnique: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({ id: 'omc-1' }),
          },
          outletMenuItem: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: 'omi-1',
                menuItemId: 'item-1',
                isCustomized: true,
                customPrice: new Prisma.Decimal('320.00'),
              },
            ]),
            create: vi.fn().mockResolvedValue({ id: 'omi-2' }),
            update: vi.fn().mockResolvedValue({ id: 'omi-1' }),
          },
        }),
      ),
    };

    const versioning = new VersioningService(
      prisma as unknown as PrismaService,
      makeContext(prisma),
    );
    const publishService = new MenuPublishService(
      prisma as unknown as PrismaService,
      makeContext(prisma),
      versioning,
    );

    const job = await publishService.executePublish(
      {
        businessId: BIZ_ID,
        versionId: 'ver-1',
        outletIds: [OUTLET_A, OUTLET_B],
        mergePolicy: MenuPublishMergePolicy.PRESERVE_OVERRIDES,
      },
      ownerActor,
      {},
    );

    expect(job.status).toBe(MenuPublishStatus.PARTIAL_FAILURE);
    expect(job.successCount).toBe(1);
    expect(job.failedCount).toBe(1);

    const outletAResult = job.outletResults.find((r) => r.outletId === OUTLET_A);
    expect(outletAResult?.appliedCount).toBe(1); // item-2 applied
    expect(outletAResult?.skippedOverrideCount).toBe(1); // customized item-1 preserved!

    // Reactivate Airport branch and retry failed outlet only
    currentOutletStatusA = OutletStatus.ACTIVE;
    const retried = await publishService.retryPublish('pub-1', {}, ownerActor, {});
    expect(retried.status).toBe(MenuPublishStatus.COMPLETED);
    expect(retried.successCount).toBe(2);
    expect(retried.failedCount).toBe(0);
    expect(retried.outletResults.every((r) => r.status === MenuPublishOutletStatus.SUCCESS)).toBe(
      true,
    );
  });
});

function createContextOrMake(prisma: unknown): MenuContextService {
  return makeContext(prisma);
}
