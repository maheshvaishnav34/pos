import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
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
import {
  AssignRolePermissionsDto,
  PermissionAssignmentMode,
} from './dto/assign-role-permissions.dto.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { ListRolesQueryDto } from './dto/list-roles-query.dto.js';
import { RoleResponseDto } from './dto/role-response.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { RolesService } from './roles.service.js';

@ApiTags('Roles')
@ApiBearerAuth('access-token')
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @Permissions('roles.manage')
  @ResponseMessage('Role created successfully')
  @ApiOperation({ summary: 'Create a new role' })
  @ApiCreatedResponse({ type: RoleResponseDto })
  async create(
    @Body() dto: CreateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RoleResponseDto> {
    return this.rolesService.createRole(dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Get()
  @Permissions('roles.manage')
  @ResponseMessage('Roles retrieved successfully')
  @ApiOperation({ summary: 'List roles with pagination and filters' })
  @ApiOkResponse({ type: [RoleResponseDto] })
  async list(@Query() query: ListRolesQueryDto) {
    return this.rolesService.listRoles(query);
  }

  @Get(':id')
  @Permissions('roles.manage')
  @ResponseMessage('Role details retrieved successfully')
  @ApiOperation({ summary: 'Get role details by ID' })
  @ApiOkResponse({ type: RoleResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<RoleResponseDto> {
    return this.rolesService.getRoleById(id);
  }

  @Patch(':id')
  @Permissions('roles.manage')
  @ResponseMessage('Role updated successfully')
  @ApiOperation({ summary: 'Update role metadata or active status' })
  @ApiOkResponse({ type: RoleResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RoleResponseDto> {
    return this.rolesService.updateRole(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('roles.manage')
  @ResponseMessage('Role deleted successfully')
  @ApiOperation({ summary: 'Delete a non-system role' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    await this.rolesService.deleteRole(id, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
    return { deleted: true, id };
  }

  @Put(':id/permissions')
  @Permissions('roles.manage')
  @ResponseMessage('Role permissions updated successfully')
  @ApiOperation({ summary: 'Assign, add, or remove permissions on a role' })
  @ApiOkResponse({ type: RoleResponseDto })
  async updatePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RoleResponseDto> {
    return this.rolesService.updateRolePermissions(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Delete(':id/permissions/:permissionId')
  @HttpCode(HttpStatus.OK)
  @Permissions('roles.manage')
  @ResponseMessage('Permission removed from role successfully')
  @ApiOperation({ summary: 'Remove a single permission from a role' })
  @ApiOkResponse({ type: RoleResponseDto })
  async removePermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('permissionId', ParseUUIDPipe) permissionId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RoleResponseDto> {
    return this.rolesService.updateRolePermissions(
      id,
      {
        permissionIds: [permissionId],
        mode: PermissionAssignmentMode.REMOVE,
      },
      actor,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        requestId: req.requestId ?? null,
      },
    );
  }
}
