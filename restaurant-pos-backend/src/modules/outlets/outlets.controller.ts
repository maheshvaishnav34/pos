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
import {
  RequireBusinessScope,
  RequireOutletScope,
} from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { ListUsersQueryDto } from '../users/dto/list-users-query.dto.js';
import { UserResponseDto } from '../users/dto/user-response.dto.js';
import { AssignMultipleOutletsDto } from './dto/assign-multiple-outlets.dto.js';
import { CreateOutletDto } from './dto/create-outlet.dto.js';
import { ListOutletsQueryDto } from './dto/list-outlets-query.dto.js';
import {
  OutletResponseDto,
  OutletSettingsResponseDto,
  OutletUserAssignmentResponseDto,
  UserOutletItemDto,
} from './dto/outlet-response.dto.js';
import { UpdateOutletSettingsDto } from './dto/update-outlet-settings.dto.js';
import { UpdateOutletStatusDto } from './dto/update-outlet-status.dto.js';
import { UpdateOutletDto } from './dto/update-outlet.dto.js';
import type {
  OutletUserRemovalResult,
  PaginatedOutletsResult,
  UserOutletsListResult,
} from './interfaces/outlet.interface.js';
import { OutletsService } from './outlets.service.js';

@ApiTags('Outlets')
@ApiBearerAuth('access-token')
@Controller()
export class OutletsController {
  constructor(private readonly outletsService: OutletsService) {}

  @Post('businesses/:businessId/outlets')
  @Permissions('outlets.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Outlet created successfully')
  @ApiOperation({ summary: 'Create a new outlet under an authorized business' })
  @ApiCreatedResponse({ type: OutletResponseDto })
  async create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateOutletDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletResponseDto> {
    return this.outletsService.createOutlet(businessId, dto, actor, extractRequestMetadata(req));
  }

  @Get('businesses/:businessId/outlets')
  @Permissions('outlets.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Outlets retrieved successfully')
  @ApiOperation({ summary: 'List authorized outlets under a business' })
  @ApiOkResponse({ type: [OutletResponseDto] })
  async listByBusiness(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListOutletsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedOutletsResult> {
    return this.outletsService.listOutlets(query, actor, businessId);
  }

  @Get('outlets')
  @Permissions('outlets.view')
  @ResponseMessage('Outlets retrieved successfully')
  @ApiOperation({
    summary: 'List authorized outlets across businesses with filters and pagination',
  })
  @ApiOkResponse({ type: [OutletResponseDto] })
  async listAll(
    @Query() query: ListOutletsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedOutletsResult> {
    return this.outletsService.listOutlets(query, actor);
  }

  @Get('outlets/:id')
  @Permissions('outlets.view')
  @RequireOutletScope('params', 'id')
  @ResponseMessage('Outlet details retrieved successfully')
  @ApiOperation({ summary: 'Get authorized outlet details by ID' })
  @ApiOkResponse({ type: OutletResponseDto })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OutletResponseDto> {
    return this.outletsService.getOutletById(id, actor);
  }

  @Patch('outlets/:id')
  @Permissions('outlets.manage')
  @RequireOutletScope('params', 'id')
  @ResponseMessage('Outlet updated successfully')
  @ApiOperation({ summary: 'Update outlet profile details' })
  @ApiOkResponse({ type: OutletResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOutletDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletResponseDto> {
    return this.outletsService.updateOutlet(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:id/status')
  @Permissions('outlets.manage')
  @RequireOutletScope('params', 'id')
  @ResponseMessage('Outlet status updated successfully')
  @ApiOperation({ summary: 'Activate, deactivate, or close an outlet' })
  @ApiOkResponse({ type: OutletResponseDto })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOutletStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletResponseDto> {
    return this.outletsService.updateOutletStatus(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/settings')
  @Permissions('outlets.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet settings retrieved successfully')
  @ApiOperation({ summary: 'Retrieve outlet-level configuration settings' })
  @ApiOkResponse({ type: OutletSettingsResponseDto })
  async getSettings(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OutletSettingsResponseDto> {
    return this.outletsService.getOutletSettings(outletId, actor);
  }

  @Patch('outlets/:outletId/settings')
  @Permissions('settings.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet settings updated successfully')
  @ApiOperation({ summary: 'Update outlet-level configuration settings' })
  @ApiOkResponse({ type: OutletSettingsResponseDto })
  async updateSettings(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: UpdateOutletSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletSettingsResponseDto> {
    return this.outletsService.updateOutletSettings(
      outletId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Get('outlets/:outletId/users')
  @Permissions('users.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet users retrieved successfully')
  @ApiOperation({ summary: 'List users assigned to the specified outlet' })
  @ApiOkResponse({ type: [UserResponseDto] })
  async listOutletUsers(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListUsersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.outletsService.listOutletUsers(outletId, query, actor);
  }

  @Post('outlets/:outletId/users/:userId')
  @Permissions('users.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('User assigned to outlet successfully')
  @ApiOperation({
    summary: 'Assign a user to an outlet after validating business membership',
  })
  @ApiCreatedResponse({ type: OutletUserAssignmentResponseDto })
  async assignUser(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletUserAssignmentResponseDto> {
    return this.outletsService.assignUserToOutlet(
      outletId,
      userId,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete('outlets/:outletId/users/:userId')
  @HttpCode(HttpStatus.OK)
  @Permissions('users.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('User removed from outlet successfully')
  @ApiOperation({ summary: 'Remove a user outlet assignment' })
  async removeUser(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletUserRemovalResult> {
    return this.outletsService.removeUserFromOutlet(
      outletId,
      userId,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Get('users/:userId/outlets')
  @Permissions('users.manage')
  @ResponseMessage('User outlet assignments retrieved successfully')
  @ApiOperation({ summary: 'List outlets assigned to a user within authorized scope' })
  @ApiOkResponse({ type: [UserOutletItemDto] })
  async listUserOutlets(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserOutletsListResult> {
    return this.outletsService.listUserOutlets(userId, actor);
  }

  @Post('users/:userId/outlets')
  @Permissions('users.manage')
  @ResponseMessage('User assigned to outlets successfully')
  @ApiOperation({
    summary: 'Assign a user to one or multiple outlets after validating business membership',
  })
  @ApiCreatedResponse({ type: [UserOutletItemDto] })
  async assignMultipleOutlets(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AssignMultipleOutletsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<UserOutletsListResult> {
    return this.outletsService.assignMultipleOutletsToUser(
      userId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }
}
