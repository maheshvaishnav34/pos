import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import {
  CreatePlatformBusinessDto,
  ListPlatformAuditLogsQueryDto,
  ListPlatformBusinessesQueryDto,
  PlatformBusinessActionDto,
  UpdatePlatformBusinessDto,
} from '../dto/tenant.dto.js';
import { TenantsService } from './tenants.service.js';

@ApiTags('Platform Admin - Tenants & System')
@ApiBearerAuth()
@Controller('platform')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('businesses')
  @Permissions('platform.admin')
  @ResponseMessage('Platform businesses retrieved successfully')
  @ApiOperation({ summary: 'List all tenant businesses across the platform (SUPER_ADMIN only)' })
  listBusinesses(
    @Query() query: ListPlatformBusinessesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tenantsService.listBusinesses(query, actor);
  }

  @Post('businesses')
  @Permissions('platform.admin')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Platform business created successfully')
  @ApiOperation({ summary: 'Create a new tenant business (SUPER_ADMIN only)' })
  createBusiness(
    @Body() dto: CreatePlatformBusinessDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.tenantsService.createBusiness(dto, actor, extractRequestMetadata(req));
  }

  @Patch('businesses/:id')
  @Permissions('platform.admin')
  @ResponseMessage('Platform business updated successfully')
  @ApiOperation({ summary: 'Update tenant business metadata (SUPER_ADMIN only)' })
  updateBusiness(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlatformBusinessDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.tenantsService.updateBusiness(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('businesses/:id/suspend')
  @Permissions('platform.admin')
  @ResponseMessage('Platform business suspended successfully')
  @ApiOperation({ summary: 'Suspend a tenant business (SUPER_ADMIN only)' })
  suspendBusiness(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlatformBusinessActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.tenantsService.suspendBusiness(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('businesses/:id/reactivate')
  @Permissions('platform.admin')
  @ResponseMessage('Platform business reactivated successfully')
  @ApiOperation({ summary: 'Reactivate a suspended tenant business (SUPER_ADMIN only)' })
  reactivateBusiness(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlatformBusinessActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.tenantsService.reactivateBusiness(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('health/system')
  @Permissions('platform.admin')
  @ResponseMessage('System health metrics retrieved successfully')
  @ApiOperation({ summary: 'Get DB, Redis, and pending queue health metrics (SUPER_ADMIN only)' })
  getSystemHealth(@CurrentUser() actor: AuthenticatedUser) {
    return this.tenantsService.getSystemHealth(actor);
  }

  @Get('audit-logs')
  @Permissions('platform.admin')
  @ResponseMessage('Cross-business audit logs retrieved successfully')
  @ApiOperation({ summary: 'Query cross-business audit logs (SUPER_ADMIN only)' })
  listAuditLogs(
    @Query() query: ListPlatformAuditLogsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tenantsService.listAuditLogs(query, actor);
  }
}
