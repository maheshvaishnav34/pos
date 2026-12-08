import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { CreateWorkScheduleDto } from '../dto/schedule.dto.js';
import { SchedulesService } from './schedules.service.js';

@ApiTags('Staff Schedules')
@ApiBearerAuth()
@Controller('outlets/:outletId/staff/schedules')
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Post()
  @Permissions('staff.manage')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Work schedule created successfully')
  @ApiOperation({ summary: 'Create a work schedule for an outlet' })
  create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateWorkScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.schedulesService.create(outletId, dto, actor);
  }

  @Get()
  @Permissions('staff.view')
  @RequireOutletScope()
  @ResponseMessage('Work schedules retrieved successfully')
  @ApiOperation({ summary: 'List work schedules for an outlet' })
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.schedulesService.findAll(outletId, actor);
  }
}
