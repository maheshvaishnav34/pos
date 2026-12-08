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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { CreateLeaveRequestDto, ReviewLeaveRequestDto } from '../dto/leave.dto.js';
import { LeavesService } from './leaves.service.js';

@ApiTags('Staff Leaves')
@ApiBearerAuth()
@Controller()
export class LeavesController {
  constructor(private readonly leavesService: LeavesService) {}

  @Post('staff/:id/leaves')
  @Permissions('staff.attendance')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Leave request submitted successfully')
  @ApiOperation({ summary: 'Create a leave request for a staff member' })
  create(
    @Param('id', ParseUUIDPipe) staffProfileId: string,
    @Body() dto: CreateLeaveRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.leavesService.create(staffProfileId, dto, actor, extractRequestMetadata(req));
  }

  @Get('staff/:id/leaves')
  @Permissions('staff.view')
  @ResponseMessage('Leave requests retrieved successfully')
  @ApiOperation({ summary: 'List leave requests for a staff member' })
  findForStaff(
    @Param('id', ParseUUIDPipe) staffProfileId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.leavesService.findForStaff(staffProfileId, actor);
  }

  @Patch('leaves/:id/approve')
  @Permissions('staff.leaves.manage')
  @ResponseMessage('Leave request approved successfully')
  @ApiOperation({ summary: 'Approve a pending leave request' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewLeaveRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.leavesService.approve(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('leaves/:id/reject')
  @Permissions('staff.leaves.manage')
  @ResponseMessage('Leave request rejected successfully')
  @ApiOperation({ summary: 'Reject a pending leave request' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewLeaveRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.leavesService.reject(id, dto, actor, extractRequestMetadata(req));
  }
}
