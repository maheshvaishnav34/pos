import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { authConfig } from '../../config/auth.config.js';
import { UserStatus } from '../../generated/prisma/enums.js';
import { TenantAuthorizationService } from '../../modules/authorization/tenant-authorization.service.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { JwtAccessPayload } from '../interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithId>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Authentication token is missing');
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.authCfg.jwtAccessSecret,
        issuer: this.authCfg.jwtIssuer,
        audience: this.authCfg.jwtAudience,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Invalid token type');
    }

    const loaded = await this.tenantAuth.loadAuthenticatedUser(payload.sub);
    if (!loaded) {
      throw new UnauthorizedException('Authenticated user no longer exists');
    }

    if (loaded.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is inactive or suspended');
    }

    const currentPasswordTimestamp = loaded.passwordChangedAt?.getTime() ?? 0;
    if ((payload.pwdUpdatedAt ?? 0) !== currentPasswordTimestamp) {
      throw new UnauthorizedException('Session invalidated after password update');
    }

    request.user = loaded.user;
    return true;
  }

  private extractBearerToken(request: RequestWithId): string | null {
    const authHeader = request.header('authorization');
    if (!authHeader) {
      return null;
    }

    const [scheme, token] = authHeader.split(' ');
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    return token.trim();
  }
}
