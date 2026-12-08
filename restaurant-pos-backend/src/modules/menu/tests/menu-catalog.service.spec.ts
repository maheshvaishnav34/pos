import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  ComboSelectionMode,
  MenuItemType,
  MenuRecordStatus,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { CombosService } from '../combos/combos.service.js';
import type { FileStoragePort, UploadedBinaryFile } from '../interfaces/menu-storage.interface.js';
import { ItemsService } from '../items/items.service.js';
import { LocalMenuFileStorageService } from '../items/local-file-storage.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { ModifiersService } from '../modifiers/modifiers.service.js';
import { VariantsService } from '../variants/variants.service.js';

function makeOwner(): AuthenticatedUser {
  return {
    id: 'owner-1',
    name: 'Owner One',
    email: 'owner@test.com',
    username: 'owner1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 10,
    roles: [
      {
        id: 'role-owner',
        code: 'BUSINESS_OWNER',
        name: 'Business Owner',
        scope: RoleScope.BUSINESS,
        hierarchyLevel: 10,
        businessId: '11111111-1111-4111-8111-111111111111',
        outletId: null,
      },
    ],
    permissions: [
      'menu.view',
      'menu.manage',
      'menu.pricing.manage',
      'menu.availability.manage',
      'menu.publish',
    ],
    businesses: [
      { businessId: '11111111-1111-4111-8111-111111111111', isOwner: true, isActive: true },
    ],
    outlets: [],
  };
}

const BIZ_ID = '11111111-1111-4111-8111-111111111111';

function createContextMock(prisma: unknown): MenuContextService {
  const tenantAuth = {
    assertHasBusinessWideAccess: vi.fn(),
    assertCanAccessBusiness: vi.fn(),
    assertCanAccessOutlet: vi.fn(),
  } as unknown as TenantAuthorizationService;
  const auditService = {
    log: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;

  return new MenuContextService(prisma as PrismaService, tenantAuth, auditService);
}

describe('Menu Catalog Domain Services', () => {
  const owner = makeOwner();

  describe('CategoriesService', () => {
    it('prevents circular parent-child hierarchy on update', async () => {
      const catA = 'cat-a';
      const catB = 'cat-b';
      const catC = 'cat-c';

      const prisma = {
        business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }) },
        menuCategory: {
          findMany: vi.fn().mockResolvedValue([
            { id: catA, parentId: null },
            { id: catB, parentId: catA },
            { id: catC, parentId: catB },
          ]),
          findUnique: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
            if (where.id === catA) {
              return Promise.resolve({
                id: catA,
                businessId: BIZ_ID,
                parentId: null,
                name: 'Starters',
                _count: { items: 0, children: 1 },
              });
            }
            if (where.id === catC) {
              return Promise.resolve({ id: catC, businessId: BIZ_ID, parentId: catB });
            }
            if (where.id === catB) {
              return Promise.resolve({ id: catB, businessId: BIZ_ID, parentId: catA });
            }
            return Promise.resolve(null);
          }),
        },
      };

      const service = new CategoriesService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
      );

      await expect(service.update(catA, { parentId: catC }, owner, {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('blocks category deletion when dependent items exist without moveItemsToCategoryId', async () => {
      const prisma = {
        menuCategory: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'cat-1',
            businessId: BIZ_ID,
            name: 'Biryani',
            _count: { items: 3, children: 0 },
          }),
        },
      };

      const service = new CategoriesService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
      );

      await expect(service.delete('cat-1', {}, owner, {})).rejects.toThrow(ConflictException);
    });
  });

  describe('ItemsService & VariantsService & FileStorage', () => {
    it('enforces business-unique SKU and prevents deleting combo-referenced item', async () => {
      const prisma = {
        business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }) },
        menuCategory: {
          findUnique: vi.fn().mockResolvedValue({ id: 'cat-1', businessId: BIZ_ID }),
        },
        menuItem: {
          findFirst: vi.fn().mockResolvedValue({ id: 'existing-item' }),
          findUnique: vi.fn().mockResolvedValue({
            id: 'item-in-combo',
            businessId: BIZ_ID,
            name: 'Burger',
            _count: { comboItems: 2 },
          }),
        },
      };
      const storage = { saveMenuImage: vi.fn(), deleteFile: vi.fn() } as FileStoragePort;
      const service = new ItemsService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
        storage,
      );

      await expect(
        service.create(
          {
            businessId: BIZ_ID,
            categoryId: 'cat-1',
            name: 'Paneer Tikka',
            sku: 'PNR-001',
            itemType: MenuItemType.VEG,
            basePrice: '249.00',
          },
          owner,
          {},
        ),
      ).rejects.toThrow(ConflictException);

      await expect(service.delete('item-in-combo', owner, {})).rejects.toThrow(ConflictException);
    });

    it('rejects disguised non-image binary payload via magic-byte inspection', async () => {
      const storage = new LocalMenuFileStorageService();
      const fakeExe: UploadedBinaryFile = {
        originalname: 'malicious.png',
        mimetype: 'image/png',
        size: 16,
        buffer: Buffer.from('MZ\x90\x00ThisIsAnExecutable'),
      };

      await expect(storage.saveMenuImage(BIZ_ID, 'item-1', fakeExe)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('creates variants using exact Decimal price strings', async () => {
      const now = new Date();
      const prisma = {
        menuItem: {
          findUnique: vi.fn().mockResolvedValue({ id: 'item-1', businessId: BIZ_ID }),
        },
        menuItemVariant: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({
              id: 'var-1',
              ...data,
              createdAt: now,
              updatedAt: now,
            }),
          ),
        },
      };

      const service = new VariantsService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
      );

      const res = await service.create(
        'item-1',
        { name: 'Large', sku: 'PZ-LRG', price: '499.5' },
        owner,
        {},
      );
      expect(res.price).toBe('499.50');
      expect(res.sku).toBe('PZ-LRG');
    });
  });

  describe('ModifiersService & CombosService', () => {
    it('rejects mandatory modifier groups with minSelections = 0 and computes accurate selection prices', async () => {
      const prisma = {
        business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_ID }) },
      };
      const service = new ModifiersService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
      );

      await expect(
        service.createGroup(
          {
            businessId: BIZ_ID,
            name: 'Crust Type',
            isMandatory: true,
            minSelections: 0,
            maxSelections: 1,
          },
          owner,
          {},
        ),
      ).rejects.toThrow(BadRequestException);

      const group = {
        id: 'grp-1',
        name: 'Crust',
        isMandatory: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          {
            id: 'opt-1',
            modifierGroupId: 'grp-1',
            name: 'Cheese Burst',
            additionalPrice: '60.25',
            maxQuantity: 1,
            isDefault: false,
            sortOrder: 0,
            status: MenuRecordStatus.ACTIVE,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      };

      const validation = service.validateSelectionRules(group, [
        { optionId: 'opt-1', quantity: 1 },
      ]);
      expect(validation.valid).toBe(true);
      expect(validation.totalQuantity).toBe(1);

      expect(() => service.validateSelectionRules(group, [])).toThrow(BadRequestException);
    });

    it('calculates combo pricing strictly in Decimal and blocks missing required selections', () => {
      const prisma = {};
      const service = new CombosService(
        prisma as unknown as PrismaService,
        createContextMock(prisma),
      );

      const combo = {
        name: 'Meal Deal',
        comboPrice: '299.10',
        items: [
          {
            id: 'ci-req',
            menuItemId: 'burger-1',
            menuItemName: 'Classic Burger',
            variantId: null,
            variantName: null,
            groupName: 'Main',
            selectionMode: ComboSelectionMode.REQUIRED,
            isSelectable: true,
            quantity: 1,
            additionalPrice: '0.00',
            sortOrder: 0,
          },
          {
            id: 'ci-opt',
            menuItemId: 'shake-1',
            menuItemName: 'Chocolate Shake',
            variantId: null,
            variantName: null,
            groupName: 'Beverage',
            selectionMode: ComboSelectionMode.OPTIONAL,
            isSelectable: true,
            quantity: 1,
            additionalPrice: '49.20',
            sortOrder: 1,
          },
        ],
      };

      expect(() => service.evaluateComboSelections(combo, [])).toThrow(BadRequestException);

      const evaluated = service.evaluateComboSelections(combo, ['ci-req', 'ci-opt']);
      expect(evaluated.totalPrice).toBe('348.30');
    });
  });
});
