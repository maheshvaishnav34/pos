import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditService } from '../../modules/audit/audit.service.js';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { RequestWithId } from '../interfaces/request-with-id.interface.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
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

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithId>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('User context is missing');
    }

    if (user.isSuperAdmin) {
      return true;
    }

    const userPermissionSet = new Set(user.permissions);
    const hasAllPermissions = requiredPermissions.every((permission) =>
      userPermissionSet.has(permission),
    );

    if (!hasAllPermissions) {
      await this.auditService.log({
        actorUserId: user.id,
        action: 'AUTHZ.PERMISSION_DENIED',
        targetType: 'ENDPOINT',
        targetId: request.originalUrl ?? request.url,
        status: 'DENIED',
        metadata: {
          method: request.method,
          requiredPermissions,
        },
        ipAddress: request.ip ?? null,
        userAgent: request.header('user-agent') ?? null,
        requestId: request.requestId ?? null,
      });

      throw new ForbiddenException('You do not have permission to perform this action');
    }

    return true;
  }
}
