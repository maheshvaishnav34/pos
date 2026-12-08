import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditService } from '../../modules/audit/audit.service.js';
import { TenantAuthorizationService } from '../../modules/authorization/tenant-authorization.service.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import {
  TENANT_SCOPE_KEY,
  type TenantScopeMetadata,
} from '../decorators/tenant-scope.decorator.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';
import { isRecord } from '../utils/env.util.js';

@Injectable()
export class TenantAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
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

    const scopeMeta = this.reflector.getAllAndOverride<TenantScopeMetadata>(TENANT_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!scopeMeta) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithId>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('User context is missing');
    }

    const container: unknown =
      scopeMeta.source === 'params'
        ? request.params
        : scopeMeta.source === 'query'
          ? request.query
          : request.body;

    const rawId = isRecord(container) ? container[scopeMeta.key] : undefined;
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      throw new BadRequestException(`Missing required tenant identifier: ${scopeMeta.key}`);
    }

    try {
      if (scopeMeta.type === 'business') {
        this.tenantAuth.assertCanAccessBusiness(user, rawId.trim());
      } else {
        await this.tenantAuth.assertCanAccessOutlet(user, rawId.trim());
      }
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) {
        await this.auditService.log({
          actorUserId: user.id,
          businessId: scopeMeta.type === 'business' ? rawId.trim() : null,
          outletId: scopeMeta.type === 'outlet' ? rawId.trim() : null,
          action: 'AUTHZ.TENANT_ACCESS_DENIED',
          targetType: scopeMeta.type.toUpperCase(),
          targetId: rawId.trim(),
          status: 'DENIED',
          ipAddress: request.ip ?? null,
          userAgent: request.header('user-agent') ?? null,
          requestId: request.requestId ?? null,
        });
      }
      throw error;
    }
  }
}
