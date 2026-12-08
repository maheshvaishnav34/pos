import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { RoleScope, UserStatus } from '../../generated/prisma/enums.js';
import type { AuditService } from '../audit/audit.service.js';
import type { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { RolesService } from './roles.service.js';

describe('RolesService', () => {
  let prisma: {
    role: { findUnique: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
    permission: { findMany: ReturnType<typeof vi.fn> };
    userRole: { count: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: RolesService;

  const superAdmin: AuthenticatedUser = {
    id: 'sa-1',
    name: 'Super Admin',
    email: 'sa@test.com',
    username: 'sa',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: true,
    highestHierarchyLevel: 1,
    roles: [],
    permissions: ['roles.manage'],
    businesses: [],
    outlets: [],
  };

  const businessAdmin: AuthenticatedUser = {
    ...superAdmin,
    id: 'admin-1',
    isSuperAdmin: false,
    highestHierarchyLevel: 20,
    permissions: ['roles.manage', 'pos.view'],
  };

  beforeEach(() => {
    prisma = {
      role: { findUnique: vi.fn(), delete: vi.fn() },
      permission: { findMany: vi.fn() },
      userRole: { count: vi.fn() },
      $transaction: vi.fn(),
    };
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanManageTargetHierarchy: (actor: AuthenticatedUser, level: number) => {
        if (!actor.isSuperAdmin && level <= actor.highestHierarchyLevel) {
          throw new ForbiddenException('hierarchy denied');
        }
      },
    } as unknown as TenantAuthorizationService;

    service = new RolesService(prisma as unknown as PrismaService, auditService, tenantAuth);
  });

  it('prevents deleting system-critical roles even by super admin', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: 'role-cashier',
      code: 'CASHIER',
      isSystem: true,
      hierarchyLevel: 50,
      scope: RoleScope.OUTLET,
    });

    await expect(service.deleteRole('role-cashier', superAdmin, {})).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('prevents granting permissions the actor does not hold', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: 'role-custom',
      code: 'CUSTOM_STAFF',
      isSystem: false,
      hierarchyLevel: 60,
      scope: RoleScope.OUTLET,
      rolePermissions: [],
    });
    prisma.permission.findMany.mockResolvedValue([{ id: 'perm-finance', code: 'finance.view' }]);

    await expect(
      service.updateRolePermissions(
        'role-custom',
        { permissionIds: ['perm-finance'] },
        businessAdmin,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
