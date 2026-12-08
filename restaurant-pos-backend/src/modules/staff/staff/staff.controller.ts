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
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import {
  CreateStaffProfileDto,
  ListStaffQueryDto,
  UpdateStaffProfileDto,
} from '../dto/staff.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('Staff')
@ApiBearerAuth()
@Controller()
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post('outlets/:outletId/staff')
  @Permissions('staff.manage')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Staff profile created successfully')
  @ApiOperation({ summary: 'Create a staff profile for an outlet user' })
  create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateStaffProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.staffService.create(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/staff')
  @Permissions('staff.view')
  @RequireOutletScope()
  @ResponseMessage('Staff profiles retrieved successfully')
  @ApiOperation({ summary: 'List staff profiles for an outlet' })
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListStaffQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.staffService.findAll(outletId, query, actor);
  }

  @Get('staff/:id')
  @Permissions('staff.view')
  @ResponseMessage('Staff profile retrieved successfully')
  @ApiOperation({ summary: 'Get a single staff profile' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.staffService.findOne(id, actor);
  }

  @Patch('staff/:id')
  @Permissions('staff.manage')
  @ResponseMessage('Staff profile updated successfully')
  @ApiOperation({ summary: 'Update a staff profile' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.staffService.update(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('staff/:id/deactivate')
  @Permissions('staff.manage')
  @ResponseMessage('Staff profile deactivated successfully')
  @ApiOperation({ summary: 'Deactivate a staff profile' })
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.staffService.deactivate(id, actor, extractRequestMetadata(req));
  }
}
