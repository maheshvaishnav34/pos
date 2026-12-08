import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthConfig } from '../../config/auth.config.js';
import { RoleScope, UserStatus } from '../../generated/prisma/enums.js';
import type { AuditService } from '../../modules/audit/audit.service.js';
import type { TenantAuthorizationService } from '../../modules/authorization/tenant-authorization.service.js';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import { TenantAccessGuard } from './tenant-access.guard.js';

function createHttpContext(req: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => (() => undefined) as unknown,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

const mockAuthCfg: AuthConfig = {
  jwtAccessSecret: 'test-access-secret-key-at-least-32-chars',
  jwtRefreshSecret: 'test-refresh-secret-key-at-least-32-chars',
  jwtIssuer: 'restaurant-pos-backend',
  jwtAudience: 'restaurant-pos-api',
  accessTokenTtl: '15m',
  refreshTokenTtl: '7d',
  refreshTokenTtlMs: 7 * 86400 * 1000,
  passwordResetTtlMinutes: 15,
  refreshCookieName: 'refresh_token',
  cookieSecure: false,
  cookieSameSite: 'lax',
  throttleTtlMs: 60000,
  throttleLimit: 100,
  authThrottleLimit: 10,
};

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'user-1',
    name: 'Test User',
    email: 'test@example.com',
    username: 'testuser',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 30,
    roles: [
      {
        id: 'role-1',
        code: 'MANAGER',
        name: 'Outlet Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: 'biz-1',
        outletId: 'outlet-1',
      },
    ],
    permissions: ['pos.view', 'users.manage'],
    businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
    outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
    ...overrides,
  };
}

describe('Security Guards', () => {
  describe('JwtAuthGuard', () => {
    it('rejects missing bearer token and expired access token', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const jwtService = new JwtService({
        secret: mockAuthCfg.jwtAccessSecret,
        signOptions: { issuer: mockAuthCfg.jwtIssuer, audience: mockAuthCfg.jwtAudience },
      });
      const tenantAuth = {
        loadAuthenticatedUser: vi.fn(),
      } as unknown as TenantAuthorizationService;

      const guard = new JwtAuthGuard(reflector, jwtService, mockAuthCfg, tenantAuth);

      await expect(
        guard.canActivate(createHttpContext({ header: () => undefined })),
      ).rejects.toThrow(UnauthorizedException);

      const expiredToken = await jwtService.signAsync(
        { sub: 'user-1', jti: 'j1', type: 'access', pwdUpdatedAt: 0 },
        { expiresIn: -10 },
      );

      await expect(
        guard.canActivate(createHttpContext({ header: () => `Bearer ${expiredToken}` })),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects inactive user and password-invalidated token, allows active valid token', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const jwtService = new JwtService({
        secret: mockAuthCfg.jwtAccessSecret,
        signOptions: { issuer: mockAuthCfg.jwtIssuer, audience: mockAuthCfg.jwtAudience },
      });
      const loadAuthenticatedUser = vi.fn();
      const tenantAuth = { loadAuthenticatedUser } as unknown as TenantAuthorizationService;
      const guard = new JwtAuthGuard(reflector, jwtService, mockAuthCfg, tenantAuth);

      const token = await jwtService.signAsync(
        { sub: 'user-1', jti: 'j1', type: 'access', pwdUpdatedAt: 0 },
        { expiresIn: 300 },
      );

      loadAuthenticatedUser.mockResolvedValueOnce({
        user: makeUser({ status: UserStatus.INACTIVE }),
        passwordChangedAt: null,
      });
      await expect(
        guard.canActivate(createHttpContext({ header: () => `Bearer ${token}` })),
      ).rejects.toThrow(UnauthorizedException);

      loadAuthenticatedUser.mockResolvedValueOnce({
        user: makeUser({ status: UserStatus.ACTIVE }),
        passwordChangedAt: new Date(Date.now()),
      });
      await expect(
        guard.canActivate(createHttpContext({ header: () => `Bearer ${token}` })),
      ).rejects.toThrow(UnauthorizedException);

      const req: Record<string, unknown> = { header: () => `Bearer ${token}` };
      loadAuthenticatedUser.mockResolvedValueOnce({
        user: makeUser({ status: UserStatus.ACTIVE }),
        passwordChangedAt: null,
      });
      await expect(guard.canActivate(createHttpContext(req))).resolves.toBe(true);
      expect(req.user).toBeDefined();
    });
  });

  describe('PermissionsGuard', () => {
    it('allows when user holds required permissions or is SUPER_ADMIN, denies otherwise', async () => {
      const getAllAndOverride = vi.fn();
      const reflector = { getAllAndOverride } as unknown as Reflector;
      const log = vi.fn().mockResolvedValue(undefined);
      const auditService = { log } as unknown as AuditService;

      const guard = new PermissionsGuard(reflector, auditService);

      getAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(['users.manage']);
      await expect(
        guard.canActivate(
          createHttpContext({
            user: makeUser({ permissions: ['users.manage'] }),
            originalUrl: '/api/v1/users',
            method: 'GET',
            header: () => undefined,
          }),
        ),
      ).resolves.toBe(true);

      getAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(['roles.manage']);
      await expect(
        guard.canActivate(
          createHttpContext({
            user: makeUser({ permissions: ['pos.view'] }),
            originalUrl: '/api/v1/roles',
            method: 'POST',
            ip: '127.0.0.1',
            header: () => 'vitest',
          }),
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(log).toHaveBeenCalledTimes(1);

      getAllAndOverride.mockReturnValueOnce(false).mockReturnValueOnce(['roles.manage']);
      await expect(
        guard.canActivate(
          createHttpContext({
            user: makeUser({ isSuperAdmin: true, permissions: [] }),
            originalUrl: '/api/v1/roles',
            method: 'POST',
            header: () => undefined,
          }),
        ),
      ).resolves.toBe(true);
    });
  });

  describe('TenantAccessGuard', () => {
    it('enforces business and outlet scope metadata', async () => {
      const getAllAndOverride = vi.fn();
      const reflector = { getAllAndOverride } as unknown as Reflector;
      const assertCanAccessBusiness = vi.fn();
      const assertCanAccessOutlet = vi.fn();
      const tenantAuth = {
        assertCanAccessBusiness,
        assertCanAccessOutlet,
      } as unknown as TenantAuthorizationService;
      const auditService = { log: vi.fn() } as unknown as AuditService;

      const guard = new TenantAccessGuard(reflector, tenantAuth, auditService);

      getAllAndOverride
        .mockReturnValueOnce(false)
        .mockReturnValueOnce({ type: 'business', source: 'params', key: 'businessId' });
      assertCanAccessBusiness.mockImplementationOnce(() => {
        throw new ForbiddenException('denied');
      });

      await expect(
        guard.canActivate(
          createHttpContext({
            user: makeUser(),
            params: { businessId: 'biz-2' },
            header: () => undefined,
          }),
        ),
      ).rejects.toThrow(ForbiddenException);

      getAllAndOverride
        .mockReturnValueOnce(false)
        .mockReturnValueOnce({ type: 'outlet', source: 'params', key: 'outletId' });
      assertCanAccessOutlet.mockResolvedValueOnce(undefined);

      await expect(
        guard.canActivate(
          createHttpContext({
            user: makeUser(),
            params: { outletId: 'outlet-1' },
            header: () => undefined,
          }),
        ),
      ).resolves.toBe(true);
    });
  });
});
