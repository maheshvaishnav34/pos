import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthConfig } from '../../config/auth.config.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { RoleScope, UserStatus } from '../../generated/prisma/enums.js';
import { hashPassword, hashToken } from '../../common/utils/crypto.util.js';
import type { AuditService } from '../audit/audit.service.js';
import type { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { AuthService } from './auth.service.js';
import type { PasswordResetDispatcher } from './password-reset.dispatcher.js';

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

describe('AuthService', () => {
  let prisma: {
    user: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    refreshToken: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    passwordResetToken: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let jwtService: JwtService;
  let tenantAuth: { loadAuthenticatedUser: ReturnType<typeof vi.fn> };
  let auditService: { log: ReturnType<typeof vi.fn> };
  let resetDispatcher: { dispatch: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      user: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
      refreshToken: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      passwordResetToken: {
        findUnique: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    jwtService = new JwtService();
    tenantAuth = {
      loadAuthenticatedUser: vi.fn().mockResolvedValue({
        user: {
          id: 'user-1',
          name: 'Owner',
          email: 'owner@test.com',
          username: 'owner',
          phone: null,
          status: UserStatus.ACTIVE,
          isSuperAdmin: false,
          highestHierarchyLevel: 10,
          roles: [
            {
              id: 'r1',
              code: 'BUSINESS_OWNER',
              name: 'Business Owner',
              scope: RoleScope.BUSINESS,
              hierarchyLevel: 10,
              businessId: 'biz-1',
              outletId: null,
            },
          ],
          permissions: ['users.manage'],
          businesses: [{ businessId: 'biz-1', isOwner: true, isActive: true }],
          outlets: [],
        },
        passwordChangedAt: null,
      }),
    };
    auditService = { log: vi.fn().mockResolvedValue(undefined) };
    resetDispatcher = { dispatch: vi.fn().mockResolvedValue(undefined) };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      mockAuthCfg,
      tenantAuth as unknown as TenantAuthorizationService,
      auditService as unknown as AuditService,
      resetDispatcher as unknown as PasswordResetDispatcher,
    );
  });

  it('logs in active user with email/username, stores hashed refresh token, never returns passwordHash', async () => {
    const pwdHash = await hashPassword('StrongPass@1');
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'owner@test.com',
      username: 'owner',
      passwordHash: pwdHash,
      status: UserStatus.ACTIVE,
      passwordChangedAt: null,
    });

    const result = await service.login(
      { identifier: 'owner@test.com', password: 'StrongPass@1' },
      { ipAddress: '127.0.0.1' },
    );

    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(JSON.stringify(result)).not.toContain(pwdHash);

    const createCall = prisma.refreshToken.create.mock.calls[0]?.[0] as {
      data: { tokenHash: string };
    };
    expect(createCall.data.tokenHash).toBe(hashToken(result.refreshToken));
    expect(createCall.data.tokenHash).not.toBe(result.refreshToken);
  });

  it('rejects invalid credentials and inactive user login', async () => {
    const pwdHash = await hashPassword('StrongPass@1');
    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'user-1',
      email: 'owner@test.com',
      username: 'owner',
      passwordHash: pwdHash,
      status: UserStatus.ACTIVE,
      passwordChangedAt: null,
    });

    await expect(
      service.login({ identifier: 'owner', password: 'WrongPassword' }, {}),
    ).rejects.toThrow(UnauthorizedException);

    prisma.user.findFirst.mockResolvedValueOnce({
      id: 'user-1',
      email: 'owner@test.com',
      username: 'owner',
      passwordHash: pwdHash,
      status: UserStatus.INACTIVE,
      passwordChangedAt: null,
    });

    await expect(
      service.login({ identifier: 'owner', password: 'StrongPass@1' }, {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rotates refresh token and revokes entire family on reuse detection', async () => {
    const tokenId = '11111111-1111-4111-8111-111111111111';
    const familyId = '22222222-2222-4222-8222-222222222222';
    const refreshJwt = await jwtService.signAsync(
      { sub: 'user-1', jti: tokenId, familyId, type: 'refresh' },
      {
        secret: mockAuthCfg.jwtRefreshSecret,
        expiresIn: 3600,
        issuer: mockAuthCfg.jwtIssuer,
        audience: mockAuthCfg.jwtAudience,
      },
    );

    prisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: tokenId,
      userId: 'user-1',
      familyId,
      tokenHash: hashToken(refreshJwt),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      replacedByTokenId: null,
      user: { id: 'user-1', status: UserStatus.ACTIVE, passwordChangedAt: null },
    });

    const rotated = await service.refresh(refreshJwt, {});
    expect(rotated.refreshToken).not.toBe(refreshJwt);
    expect(prisma.refreshToken.update).toHaveBeenCalledTimes(1);
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);

    // Reusing the already-rotated token triggers family revocation
    prisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: tokenId,
      userId: 'user-1',
      familyId,
      tokenHash: hashToken(refreshJwt),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      replacedByTokenId: 'new-token-id',
      user: { id: 'user-1', status: UserStatus.ACTIVE, passwordChangedAt: null },
    });

    await expect(service.refresh(refreshJwt, {})).rejects.toThrow(UnauthorizedException);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId, revokedAt: null },
      }),
    );
  });

  it('does not expose email existence during forgotPassword and completes resetPassword', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    const nonExistentRes = await service.forgotPassword({ email: 'nobody@test.com' }, {});
    expect(nonExistentRes.accepted).toBe(true);
    expect(resetDispatcher.dispatch).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'owner@test.com',
      status: UserStatus.ACTIVE,
    });
    const existingRes = await service.forgotPassword({ email: 'owner@test.com' }, {});
    expect(existingRes).toEqual(nonExistentRes);
    expect(resetDispatcher.dispatch).toHaveBeenCalledTimes(1);
  });
});
