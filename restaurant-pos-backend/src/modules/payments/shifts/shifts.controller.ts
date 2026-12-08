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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { CloseShiftDto, ListShiftsQueryDto } from '../dto/close-shift.dto.js';
import { OpenShiftDto } from '../dto/open-shift.dto.js';
import { CashierShiftResponseDto } from '../dto/payment-response.dto.js';
import type { PaginatedShiftsResult } from '../interfaces/payment.interface.js';
import { ShiftsService } from './shifts.service.js';

@ApiTags('Cashier Shifts')
@ApiBearerAuth('access-token')
@Controller('outlets/:outletId/shifts')
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  @Post('open')
  @Permissions('shift.open')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Cashier shift opened successfully')
  @ApiOperation({ summary: 'Open a new cashier shift with opening cash float' })
  @ApiCreatedResponse({ type: CashierShiftResponseDto })
  async openShift(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: OpenShiftDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CashierShiftResponseDto> {
    return this.shiftsService.openShift(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('current')
  @Permissions('shift.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Current cashier shift retrieved successfully')
  @ApiOperation({ summary: 'Get the caller current open cashier shift in an outlet' })
  @ApiOkResponse({ type: CashierShiftResponseDto })
  async getCurrentShift(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CashierShiftResponseDto> {
    return this.shiftsService.getCurrentShift(outletId, actor);
  }

  @Post('close')
  @HttpCode(HttpStatus.OK)
  @Permissions('shift.close')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Cashier shift closed successfully')
  @ApiOperation({ summary: 'Close cashier shift with counted cash and variance calculation' })
  @ApiOkResponse({ type: CashierShiftResponseDto })
  async closeShift(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CloseShiftDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CashierShiftResponseDto> {
    return this.shiftsService.closeShift(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get()
  @Permissions('shift.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Cashier shifts retrieved successfully')
  @ApiOperation({ summary: 'List cashier shifts for an outlet with pagination' })
  @ApiOkResponse({ type: [CashierShiftResponseDto] })
  async listShifts(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListShiftsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedShiftsResult> {
    return this.shiftsService.listShifts(outletId, query, actor);
  }

  @Get(':id')
  @Permissions('shift.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Cashier shift details retrieved successfully')
  @ApiOperation({ summary: 'Get cashier shift details and payment breakdown' })
  @ApiOkResponse({ type: CashierShiftResponseDto })
  async getShift(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CashierShiftResponseDto> {
    return this.shiftsService.getShiftById(outletId, id, actor);
  }
}
