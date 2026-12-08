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
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { RegisterDeviceDto, UpdateDeviceDto } from '../dto/device.dto.js';
import { DevicesService } from './devices.service.js';

@ApiTags('Devices')
@ApiBearerAuth()
@Controller()
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get('outlets/:outletId/devices')
  @Permissions('settings.view')
  @RequireOutletScope()
  @ResponseMessage('Devices retrieved successfully')
  @ApiOperation({ summary: 'List registered devices for an outlet' })
  listDevices(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.devicesService.listDevices(outletId, actor);
  }

  @Post('outlets/:outletId/devices')
  @Permissions('devices.manage')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Device registered successfully')
  @ApiOperation({ summary: 'Register a POS, KDS, printer, or drawer device for an outlet' })
  registerDevice(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: RegisterDeviceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.devicesService.registerDevice(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:outletId/devices/:id')
  @Permissions('devices.manage')
  @RequireOutletScope()
  @ResponseMessage('Device updated successfully')
  @ApiOperation({ summary: 'Update a registered device' })
  updateDevice(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.devicesService.updateDevice(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('devices/:id/heartbeat')
  @Permissions('devices.manage')
  @ResponseMessage('Device heartbeat recorded successfully')
  @ApiOperation({ summary: 'Record device heartbeat ping and mark device online' })
  recordHeartbeat(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.devicesService.recordHeartbeat(id, actor);
  }
}
