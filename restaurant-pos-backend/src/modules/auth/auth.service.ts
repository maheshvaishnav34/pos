import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type {
  AuthenticatedUser,
  JwtAccessPayload,
  JwtRefreshPayload,
} from '../../common/interfaces/authenticated-user.interface.js';
import {
  generateSecureToken,
  hashPassword,
  hashToken,
  verifyPassword,
  verifyPasswordTimingSafe,
} from '../../common/utils/crypto.util.js';
import { authConfig } from '../../config/auth.config.js';
import { PrismaService } from '../../database/prisma.service.js';
import { UserStatus } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { AuthTokensResponseDto, ForgotPasswordResponseDto } from './dto/auth-response.dto.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import {
  PASSWORD_RESET_DISPATCHER,
  type PasswordResetDispatcher,
} from './password-reset.dispatcher.js';

function parseTtlToSeconds(ttl: string, fallbackSeconds: number): number {
  const match = /^(\d+)([smhd])$/i.exec(ttl.trim());
  if (!match) {
    return fallbackSeconds;
  }

  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };

  return amount * (multipliers[unit] ?? 1);
}

@Injectable()
export class AuthService {
  private readonly accessTokenTtlSeconds: number;
  private readonly refreshTokenTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
    @Inject(PASSWORD_RESET_DISPATCHER)
    private readonly resetDispatcher: PasswordResetDispatcher,
  ) {
    this.accessTokenTtlSeconds = parseTtlToSeconds(this.authCfg.accessTokenTtl, 900);
    this.refreshTokenTtlSeconds = parseTtlToSeconds(this.authCfg.refreshTokenTtl, 7 * 86400);
  }

  async login(dto: LoginDto, meta: RequestMetadata): Promise<AuthTokensResponseDto> {
    const identifier = dto.identifier.trim().toLowerCase();

    const userRecord = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      select: {
        id: true,
        email: true,
        username: true,
        passwordHash: true,
        status: true,
        passwordChangedAt: true,
      },
    });

    const isPasswordValid = await verifyPasswordTimingSafe(userRecord?.passwordHash, dto.password);

    if (!userRecord || !isPasswordValid) {
      await this.auditService.log({
        actorUserId: userRecord?.id ?? null,
        action: 'AUTH.LOGIN_FAILED',
        targetType: 'AUTH_SESSION',
        targetId: userRecord?.id ?? null,
        status: 'FAILURE',
        metadata: { reason: 'invalid_credentials' },
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (userRecord.status !== UserStatus.ACTIVE) {
      await this.auditService.log({
        actorUserId: userRecord.id,
        action: 'AUTH.LOGIN_BLOCKED_INACTIVE',
        targetType: 'AUTH_SESSION',
        targetId: userRecord.id,
        status: 'DENIED',
        metadata: { status: userRecord.status },
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });
      throw new ForbiddenException('Account is inactive or suspended');
    }

    const familyId = randomUUID();
    const refreshTokenId = randomUUID();
    const accessToken = await this.signAccessToken(userRecord.id, userRecord.passwordChangedAt);
    const refreshToken = await this.signRefreshToken(userRecord.id, refreshTokenId, familyId);
    const refreshExpiresAt = new Date(Date.now() + this.refreshTokenTtlSeconds * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          id: refreshTokenId,
          userId: userRecord.id,
          familyId,
          tokenHash: hashToken(refreshToken),
          expiresAt: refreshExpiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 512) : null,
        },
      });

      await tx.user.update({
        where: { id: userRecord.id },
        data: { lastLoginAt: new Date() },
      });
    });

    const loaded = await this.tenantAuth.loadAuthenticatedUser(userRecord.id);
    if (!loaded) {
      throw new UnauthorizedException('Unable to resolve user context');
    }

    await this.auditService.log({
      actorUserId: userRecord.id,
      action: 'AUTH.LOGIN_SUCCESS',
      targetType: 'AUTH_SESSION',
      targetId: refreshTokenId,
      status: 'SUCCESS',
      metadata: { familyId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresInSeconds: this.accessTokenTtlSeconds,
      user: loaded.user,
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMetadata,
  ): Promise<AuthTokensResponseDto> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    let payload: JwtRefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(rawRefreshToken, {
        secret: this.authCfg.jwtRefreshSecret,
        issuer: this.authCfg.jwtIssuer,
        audience: this.authCfg.jwtAudience,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.jti || !payload.familyId) {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existingToken = await this.prisma.refreshToken.findUnique({
      where: { id: payload.jti },
      include: {
        user: {
          select: {
            id: true,
            status: true,
            passwordChangedAt: true,
          },
        },
      },
    });

    if (
      !existingToken ||
      existingToken.tokenHash !== tokenHash ||
      existingToken.userId !== payload.sub
    ) {
      throw new UnauthorizedException('Refresh token not recognized');
    }

    if (existingToken.revokedAt !== null || existingToken.replacedByTokenId !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existingToken.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditService.log({
        actorUserId: existingToken.userId,
        action: 'AUTH.TOKEN_REUSE_DETECTED',
        targetType: 'AUTH_SESSION',
        targetId: existingToken.id,
        status: 'DENIED',
        metadata: { familyId: existingToken.familyId },
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });

      throw new UnauthorizedException('Refresh token reuse detected; session family revoked');
    }

    if (existingToken.expiresAt <= new Date()) {
      await this.prisma.refreshToken.update({
        where: { id: existingToken.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token has expired');
    }

    if (existingToken.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is inactive or suspended');
    }

    const newRefreshTokenId = randomUUID();
    const newAccessToken = await this.signAccessToken(
      existingToken.user.id,
      existingToken.user.passwordChangedAt,
    );
    const newRefreshToken = await this.signRefreshToken(
      existingToken.user.id,
      newRefreshTokenId,
      existingToken.familyId,
    );
    const newExpiresAt = new Date(Date.now() + this.refreshTokenTtlSeconds * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: existingToken.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newRefreshTokenId,
        },
      });

      await tx.refreshToken.create({
        data: {
          id: newRefreshTokenId,
          userId: existingToken.userId,
          familyId: existingToken.familyId,
          tokenHash: hashToken(newRefreshToken),
          expiresAt: newExpiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 512) : null,
        },
      });
    });

    const loaded = await this.tenantAuth.loadAuthenticatedUser(existingToken.userId);
    if (!loaded) {
      throw new UnauthorizedException('Unable to resolve user context');
    }

    await this.auditService.log({
      actorUserId: existingToken.userId,
      action: 'AUTH.TOKEN_REFRESHED',
      targetType: 'AUTH_SESSION',
      targetId: newRefreshTokenId,
      status: 'SUCCESS',
      metadata: { familyId: existingToken.familyId },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      tokenType: 'Bearer',
      expiresInSeconds: this.accessTokenTtlSeconds,
      user: loaded.user,
    };
  }

  async logout(
    actor: AuthenticatedUser,
    rawRefreshToken: string | undefined,
    allSessions: boolean,
    meta: RequestMetadata,
  ): Promise<{ loggedOut: true }> {
    const now = new Date();

    if (allSessions || !rawRefreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: actor.id, revokedAt: null },
        data: { revokedAt: now },
      });
    } else {
      const tokenHash = hashToken(rawRefreshToken);
      const tokenRecord = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, familyId: true },
      });

      if (tokenRecord && tokenRecord.userId === actor.id) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId, userId: actor.id, revokedAt: null },
          data: { revokedAt: now },
        });
      }
    }

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'AUTH.LOGOUT',
      targetType: 'AUTH_SESSION',
      targetId: actor.id,
      status: 'SUCCESS',
      metadata: { allSessions: allSessions || !rawRefreshToken },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { loggedOut: true };
  }

  getMe(actor: AuthenticatedUser): AuthenticatedUser {
    return actor;
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
    meta: RequestMetadata,
  ): Promise<{ changed: true }> {
    const userRecord = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, passwordHash: true, status: true },
    });

    if (!userRecord || userRecord.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is not active');
    }

    const validCurrent = await verifyPassword(userRecord.passwordHash, dto.currentPassword);
    if (!validCurrent) {
      await this.auditService.log({
        actorUserId: actor.id,
        action: 'AUTH.PASSWORD_CHANGE_FAILED',
        targetType: 'USER',
        targetId: actor.id,
        status: 'FAILURE',
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    const newHash = await hashPassword(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: now,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: actor.id, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'AUTH.PASSWORD_CHANGED',
      targetType: 'USER',
      targetId: actor.id,
      status: 'SUCCESS',
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { changed: true };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    meta: RequestMetadata,
  ): Promise<ForgotPasswordResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, status: true },
    });

    if (user && user.status === UserStatus.ACTIVE) {
      const rawToken = generateSecureToken(32);
      const tokenHash = hashToken(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + this.authCfg.passwordResetTtlMinutes * 60 * 1000);

      await this.prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        });

        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
            requestedIp: meta.ipAddress ?? null,
          },
        });
      });

      await this.resetDispatcher.dispatch({
        userId: user.id,
        email: user.email,
        token: rawToken,
        expiresAt,
      });

      await this.auditService.log({
        actorUserId: user.id,
        action: 'AUTH.PASSWORD_RESET_REQUESTED',
        targetType: 'USER',
        targetId: user.id,
        status: 'SUCCESS',
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });
    } else {
      await this.auditService.log({
        actorUserId: null,
        action: 'AUTH.PASSWORD_RESET_REQUESTED',
        targetType: 'USER',
        targetId: null,
        status: 'SUCCESS',
        metadata: { matchedActiveAccount: false },
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        requestId: meta.requestId ?? null,
      });
    }

    return {
      accepted: true,
      message: 'If an account with that email exists, password reset instructions have been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMetadata): Promise<{ reset: true }> {
    const tokenHash = hashToken(dto.token.trim());
    const now = new Date();

    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, status: true },
        },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= now ||
      resetRecord.user.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const newHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: resetRecord.userId, usedAt: null },
        data: { usedAt: now },
      });

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash: newHash,
          passwordChangedAt: now,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    await this.auditService.log({
      actorUserId: resetRecord.userId,
      action: 'AUTH.PASSWORD_RESET_COMPLETED',
      targetType: 'USER',
      targetId: resetRecord.userId,
      status: 'SUCCESS',
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return { reset: true };
  }

  private async signAccessToken(userId: string, passwordChangedAt: Date | null): Promise<string> {
    const payload: JwtAccessPayload = {
      sub: userId,
      jti: randomUUID(),
      type: 'access',
      pwdUpdatedAt: passwordChangedAt?.getTime() ?? 0,
    };

    return this.jwtService.signAsync(payload, {
      secret: this.authCfg.jwtAccessSecret,
      expiresIn: this.accessTokenTtlSeconds,
      issuer: this.authCfg.jwtIssuer,
      audience: this.authCfg.jwtAudience,
    });
  }

  private async signRefreshToken(
    userId: string,
    tokenId: string,
    familyId: string,
  ): Promise<string> {
    const payload: JwtRefreshPayload = {
      sub: userId,
      jti: tokenId,
      familyId,
      type: 'refresh',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.authCfg.jwtRefreshSecret,
      expiresIn: this.refreshTokenTtlSeconds,
      issuer: this.authCfg.jwtIssuer,
      audience: this.authCfg.jwtAudience,
    });
  }
}
