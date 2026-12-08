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
  AttendanceSummaryQueryDto,
  ListAttendanceQueryDto,
  RecordAttendanceDto,
  UpdateAttendanceDto,
} from '../dto/attendance.dto.js';
import { AttendanceService } from './attendance.service.js';

@ApiTags('Staff Attendance')
@ApiBearerAuth()
@Controller('outlets/:outletId/attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('summary')
  @Permissions('staff.view')
  @RequireOutletScope()
  @ResponseMessage('Attendance summary retrieved successfully')
  @ApiOperation({ summary: 'Get attendance and cashier shift summary for an outlet' })
  getSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: AttendanceSummaryQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.getSummary(outletId, query, actor);
  }

  @Post()
  @Permissions('staff.attendance')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Attendance recorded successfully')
  @ApiOperation({ summary: 'Record staff attendance (idempotent per staff and date)' })
  record(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: RecordAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.attendanceService.record(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get()
  @Permissions('staff.view')
  @RequireOutletScope()
  @ResponseMessage('Attendance records retrieved successfully')
  @ApiOperation({ summary: 'List staff attendance records for an outlet' })
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListAttendanceQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.findAll(outletId, query, actor);
  }

  @Patch(':id')
  @Permissions('staff.attendance')
  @RequireOutletScope()
  @ResponseMessage('Attendance updated successfully')
  @ApiOperation({ summary: 'Update an attendance record (e.g. check-out, breaks)' })
  update(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.attendanceService.update(outletId, id, dto, actor, extractRequestMetadata(req));
  }
}
