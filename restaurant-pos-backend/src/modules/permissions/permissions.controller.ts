import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { CreatePermissionDto } from './dto/create-permission.dto.js';
import { ListPermissionsQueryDto } from './dto/list-permissions-query.dto.js';
import { PermissionResponseDto } from './dto/permission-response.dto.js';
import { PermissionsService } from './permissions.service.js';

@ApiTags('Permissions')
@ApiBearerAuth('access-token')
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @Permissions('roles.manage')
  @ResponseMessage('Permissions retrieved successfully')
  @ApiOperation({ summary: 'List all RBAC permissions' })
  @ApiOkResponse({ type: [PermissionResponseDto] })
  async list(@Query() query: ListPermissionsQueryDto): Promise<PermissionResponseDto[]> {
    return this.permissionsService.listPermissions(query);
  }

  @Post()
  @Permissions('roles.manage')
  @ResponseMessage('Permission created successfully')
  @ApiOperation({ summary: 'Create a custom permission' })
  @ApiCreatedResponse({ type: PermissionResponseDto })
  async create(
    @Body() dto: CreatePermissionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PermissionResponseDto> {
    return this.permissionsService.createPermission(dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }
}
