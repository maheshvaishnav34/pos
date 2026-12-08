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
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { CreateStationDto } from './dto/create-station.dto.js';
import {
  KdsBootstrapQueryDto,
  KdsBootstrapResponseDto,
  KitchenStationResponseDto,
} from './dto/kitchen-response.dto.js';
import { UpdateStationDto } from './dto/update-station.dto.js';
import type { KdsBootstrapPayload } from './interfaces/kds-screen.interface.js';
import type { StationDeletionResult } from './interfaces/station.interface.js';
import { KitchenService } from './kitchen.service.js';

@ApiTags('Kitchen Display System (KDS) & Stations')
@ApiBearerAuth('access-token')
@Controller('outlets/:outletId/kitchen')
export class KitchenController {
  constructor(private readonly kitchenService: KitchenService) {}

  @Post('stations')
  @Permissions('kitchen.stations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Kitchen station created successfully')
  @ApiOperation({ summary: 'Create a kitchen preparation station for an outlet' })
  @ApiCreatedResponse({ type: KitchenStationResponseDto })
  async createStation(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateStationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KitchenStationResponseDto> {
    return this.kitchenService.createStation(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('stations')
  @Permissions('kitchen.stations.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Kitchen stations retrieved successfully')
  @ApiOperation({ summary: 'List kitchen stations in an outlet' })
  @ApiOkResponse({ type: [KitchenStationResponseDto] })
  async listStations(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<KitchenStationResponseDto[]> {
    return this.kitchenService.listStations(outletId, actor);
  }

  @Patch('stations/:id')
  @Permissions('kitchen.stations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Kitchen station updated successfully')
  @ApiOperation({ summary: 'Update a kitchen station and category routing rules' })
  @ApiOkResponse({ type: KitchenStationResponseDto })
  async updateStation(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KitchenStationResponseDto> {
    return this.kitchenService.updateStation(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Delete('stations/:id')
  @HttpCode(HttpStatus.OK)
  @Permissions('kitchen.stations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Kitchen station deleted successfully')
  @ApiOperation({ summary: 'Delete a kitchen station from an outlet' })
  async deleteStation(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<StationDeletionResult> {
    return this.kitchenService.deleteStation(outletId, id, actor, extractRequestMetadata(req));
  }

  @Get('kds')
  @Permissions('kitchen.view_kot')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('KDS bootstrap state retrieved successfully')
  @ApiOperation({ summary: 'Bootstrap active KOT queue for a KDS terminal or station' })
  @ApiOkResponse({ type: KdsBootstrapResponseDto })
  async bootstrapKds(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: KdsBootstrapQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<KdsBootstrapPayload> {
    return this.kitchenService.getKdsBootstrap(outletId, query, actor);
  }
}
