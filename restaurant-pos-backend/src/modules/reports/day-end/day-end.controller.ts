import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import type {
  CloseDayDto,
  DayEndHistoryQueryDto,
  LockDayDto,
  ReopenDayDto,
} from '../dto/day-end.dto.js';
import { DayEndService } from './day-end.service.js';

@ApiTags('Reports - Day-End Close')
@ApiBearerAuth('access-token')
@Controller('outlets/:outletId/day-end')
export class DayEndController {
  constructor(private readonly dayEndService: DayEndService) {}

  @Get('current')
  @Permissions('day_end.view')
  @ApiOperation({ summary: 'Get or initialize current open business date for outlet' })
  getCurrent(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dayEndService.getCurrent(outletId, actor);
  }

  @Post('close')
  @HttpCode(HttpStatus.OK)
  @Permissions('day_end.close')
  @ApiOperation({ summary: 'Close business day and reconcile closing cash variance' })
  closeDay(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CloseDayDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.dayEndService.closeDay(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Post('lock')
  @HttpCode(HttpStatus.OK)
  @Permissions('day_end.lock')
  @ApiOperation({ summary: 'Lock a closed business day to block new orders' })
  lockDay(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: LockDayDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.dayEndService.lockDay(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Post('reopen')
  @HttpCode(HttpStatus.OK)
  @Permissions('day_end.reopen')
  @ApiOperation({ summary: 'Reopen a closed or locked business day with mandatory reason' })
  reopenDay(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: ReopenDayDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.dayEndService.reopenDay(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('history')
  @Permissions('day_end.view')
  @ApiOperation({ summary: 'List historical day-end close records for outlet' })
  getHistory(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DayEndHistoryQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dayEndService.getHistory(outletId, query, actor);
  }
}
