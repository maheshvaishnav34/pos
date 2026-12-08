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
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OptionalJsonBody } from '../../common/decorators/optional-body.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { createGlobalValidationPipe } from '../../common/pipes/validation.pipe.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { ListUsersQueryDto } from '../users/dto/list-users-query.dto.js';
import { UserResponseDto } from '../users/dto/user-response.dto.js';
import { BusinessesService } from './businesses.service.js';
import { AssignBusinessUserDto } from './dto/assign-business-user.dto.js';
import {
  BusinessResponseDto,
  BusinessSettingsResponseDto,
  BusinessUserAssignmentResponseDto,
} from './dto/business-response.dto.js';
import { CreateBusinessDto } from './dto/create-business.dto.js';
import { ListBusinessesQueryDto } from './dto/list-businesses-query.dto.js';
import { UpdateBusinessSettingsDto } from './dto/update-business-settings.dto.js';
import { UpdateBusinessStatusDto } from './dto/update-business-status.dto.js';
import { UpdateBusinessDto } from './dto/update-business.dto.js';
import type {
  BusinessUserRemovalResult,
  PaginatedBusinessesResult,
} from './interfaces/business.interface.js';

@ApiTags('Businesses')
@ApiBearerAuth('access-token')
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @Post()
  @Permissions('businesses.manage')
  @ResponseMessage('Business created successfully')
  @ApiOperation({ summary: 'Create a new business with default business settings' })
  @ApiCreatedResponse({ type: BusinessResponseDto })
  async create(
    @Body() dto: CreateBusinessDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessResponseDto> {
    return this.businessesService.createBusiness(dto, actor, extractRequestMetadata(req));
  }

  @Get()
  @Permissions('businesses.view')
  @ResponseMessage('Businesses retrieved successfully')
  @ApiOperation({ summary: 'List authorized businesses with search, filters, and pagination' })
  @ApiOkResponse({ type: [BusinessResponseDto] })
  async list(
    @Query() query: ListBusinessesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedBusinessesResult> {
    return this.businessesService.listBusinesses(query, actor);
  }

  @Get(':id')
  @Permissions('businesses.view')
  @RequireBusinessScope('params', 'id')
  @ResponseMessage('Business details retrieved successfully')
  @ApiOperation({ summary: 'Get authorized business details by ID' })
  @ApiOkResponse({ type: BusinessResponseDto })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<BusinessResponseDto> {
    return this.businessesService.getBusinessById(id, actor);
  }

  @Patch(':id')
  @Permissions('businesses.manage')
  @RequireBusinessScope('params', 'id')
  @ResponseMessage('Business updated successfully')
  @ApiOperation({ summary: 'Update business profile information' })
  @ApiOkResponse({ type: BusinessResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessResponseDto> {
    return this.businessesService.updateBusiness(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch(':id/status')
  @Permissions('businesses.manage')
  @RequireBusinessScope('params', 'id')
  @ResponseMessage('Business status updated successfully')
  @ApiOperation({ summary: 'Activate, deactivate, or suspend a business' })
  @ApiOkResponse({ type: BusinessResponseDto })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessResponseDto> {
    return this.businessesService.updateBusinessStatus(id, dto, actor, extractRequestMetadata(req));
  }

  @Get(':businessId/settings')
  @Permissions('businesses.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Business settings retrieved successfully')
  @ApiOperation({ summary: 'Retrieve business-level configuration settings' })
  @ApiOkResponse({ type: BusinessSettingsResponseDto })
  async getSettings(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<BusinessSettingsResponseDto> {
    return this.businessesService.getBusinessSettings(businessId, actor);
  }

  @Patch(':businessId/settings')
  @Permissions('settings.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Business settings updated successfully')
  @ApiOperation({ summary: 'Update business-level configuration settings' })
  @ApiOkResponse({ type: BusinessSettingsResponseDto })
  async updateSettings(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: UpdateBusinessSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessSettingsResponseDto> {
    return this.businessesService.updateBusinessSettings(
      businessId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Get(':businessId/users')
  @Permissions('users.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Business users retrieved successfully')
  @ApiOperation({ summary: 'List users belonging to the specified business' })
  @ApiOkResponse({ type: [UserResponseDto] })
  async listUsers(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListUsersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.businessesService.listBusinessUsers(businessId, query, actor);
  }

  @Post(':businessId/users/:userId')
  @Permissions('users.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('User assigned to business successfully')
  @ApiOperation({ summary: 'Assign a user to a business' })
  @ApiBody({ type: AssignBusinessUserDto, required: false })
  @ApiCreatedResponse({ type: BusinessUserAssignmentResponseDto })
  async assignUser(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: AssignBusinessUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessUserAssignmentResponseDto> {
    return this.businessesService.assignUserToBusiness(
      businessId,
      userId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete(':businessId/users/:userId')
  @HttpCode(HttpStatus.OK)
  @Permissions('users.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('User removed from business successfully')
  @ApiOperation({ summary: 'Remove a user from a business and its outlets' })
  async removeUser(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<BusinessUserRemovalResult> {
    return this.businessesService.removeUserFromBusiness(
      businessId,
      userId,
      actor,
      extractRequestMetadata(req),
    );
  }
}
