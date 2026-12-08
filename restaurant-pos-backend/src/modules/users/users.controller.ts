import {
  Body,
  Controller,
  Get,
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
import { AssignUserOutletsDto } from './dto/assign-user-outlets.dto.js';
import { AssignUserRolesDto } from './dto/assign-user-roles.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth('access-token')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Permissions('users.manage')
  @ResponseMessage('User created successfully')
  @ApiOperation({ summary: 'Create a new user within authorized business/outlet scope' })
  @ApiCreatedResponse({ type: UserResponseDto })
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserResponseDto> {
    return this.usersService.createUser(dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Get()
  @Permissions('users.manage')
  @ResponseMessage('Users retrieved successfully')
  @ApiOperation({ summary: 'List users with pagination and tenant isolation' })
  @ApiOkResponse({ type: [UserResponseDto] })
  async list(@Query() query: ListUsersQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usersService.listUsers(query, actor);
  }

  @Get(':id')
  @Permissions('users.manage')
  @ResponseMessage('User retrieved successfully')
  @ApiOperation({ summary: 'Get user details by ID' })
  @ApiOkResponse({ type: UserResponseDto })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponseDto> {
    return this.usersService.getUserById(id, actor);
  }

  @Patch(':id')
  @Permissions('users.manage')
  @ResponseMessage('User updated successfully')
  @ApiOperation({ summary: 'Update user profile, role assignments, and outlet access' })
  @ApiOkResponse({ type: UserResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserResponseDto> {
    return this.usersService.updateUser(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Patch(':id/status')
  @Permissions('users.manage')
  @ResponseMessage('User status updated successfully')
  @ApiOperation({ summary: 'Activate, deactivate, or suspend a user' })
  @ApiOkResponse({ type: UserResponseDto })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserResponseDto> {
    return this.usersService.updateUserStatus(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Put(':id/roles')
  @Permissions('users.manage')
  @ResponseMessage('User roles assigned successfully')
  @ApiOperation({ summary: 'Assign scoped roles to a user' })
  @ApiOkResponse({ type: UserResponseDto })
  async assignRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignUserRolesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserResponseDto> {
    return this.usersService.assignRoles(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }

  @Put(':id/outlets')
  @Permissions('users.manage')
  @ResponseMessage('User outlet access assigned successfully')
  @ApiOperation({ summary: 'Assign outlet access to a user' })
  @ApiOkResponse({ type: UserResponseDto })
  async assignOutlets(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignUserOutletsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserResponseDto> {
    return this.usersService.assignOutlets(id, dto, actor, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: req.requestId ?? null,
    });
  }
}
