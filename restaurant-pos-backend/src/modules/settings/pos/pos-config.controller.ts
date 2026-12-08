import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { UpdatePosConfigDto } from '../dto/pos-config.dto.js';
import { PosConfigService } from './pos-config.service.js';

@ApiTags('POS Settings')
@ApiBearerAuth()
@Controller('outlets/:outletId/settings/pos')
export class PosConfigController {
  constructor(private readonly posConfigService: PosConfigService) {}

  @Get()
  @Permissions('settings.view')
  @RequireOutletScope()
  @ResponseMessage('POS configuration retrieved successfully')
  @ApiOperation({ summary: 'Get outlet POS configuration' })
  getPosConfig(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.posConfigService.getPosConfig(outletId, actor);
  }

  @Patch()
  @Permissions('settings.manage')
  @RequireOutletScope()
  @ResponseMessage('POS configuration updated successfully')
  @ApiOperation({ summary: 'Update outlet POS configuration' })
  updatePosConfig(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: UpdatePosConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.posConfigService.updatePosConfig(outletId, dto, actor, extractRequestMetadata(req));
  }
}
