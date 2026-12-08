import {
  Body,
  Controller,
  Get,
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
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { OptionalJsonBody } from '../../../common/decorators/optional-body.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { createGlobalValidationPipe } from '../../../common/pipes/validation.pipe.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { KotResponseDto } from '../dto/order-response.dto.js';
import { SendKotDto } from '../dto/send-kot.dto.js';
import { ListKotsQueryDto, RefireKotDto, RejectKotDto } from '../dto/update-kot-status.dto.js';
import type { PaginatedKotsResult } from '../interfaces/order.interface.js';
import { KotService } from './kot.service.js';

@ApiTags('Kitchen Order Tickets (KOT)')
@ApiBearerAuth('access-token')
@Controller()
export class KotController {
  constructor(private readonly kotService: KotService) {}

  @Post('orders/:orderId/kot')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT sent to kitchen successfully')
  @ApiOperation({ summary: 'Generate and send a KOT for pending order items' })
  @ApiBody({ type: SendKotDto, required: false })
  @ApiCreatedResponse({ type: KotResponseDto })
  async sendKot(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: SendKotDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.sendKot(orderId, dto ?? {}, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/kots')
  @Permissions('kitchen.view_kot')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('KOTs retrieved successfully')
  @ApiOperation({ summary: 'List outlet KOTs filtered by status, station, and date' })
  @ApiOkResponse({ type: [KotResponseDto] })
  async listKots(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListKotsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedKotsResult> {
    return this.kotService.listOutletKots(outletId, query, actor);
  }

  @Get('kots/:kotId')
  @Permissions('kitchen.view_kot')
  @ResponseMessage('KOT details retrieved successfully')
  @ApiOperation({ summary: 'Get KOT detail by ID' })
  @ApiOkResponse({ type: KotResponseDto })
  async getKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<KotResponseDto> {
    return this.kotService.getKotById(kotId, actor);
  }

  @Patch('kots/:kotId/accept')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT accepted successfully')
  @ApiOperation({ summary: 'Mark KOT ACCEPTED by kitchen staff' })
  @ApiOkResponse({ type: KotResponseDto })
  async acceptKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.acceptKot(kotId, actor, extractRequestMetadata(req));
  }

  @Patch('kots/:kotId/prepare')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT marked PREPARING successfully')
  @ApiOperation({ summary: 'Mark KOT and attached order PREPARING' })
  @ApiOkResponse({ type: KotResponseDto })
  async prepareKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.prepareKot(kotId, actor, extractRequestMetadata(req));
  }

  @Patch('kots/:kotId/ready')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT marked READY successfully')
  @ApiOperation({ summary: 'Mark KOT READY and promote order to READY if all KOTs complete' })
  @ApiOkResponse({ type: KotResponseDto })
  async readyKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.markKotReady(kotId, actor, extractRequestMetadata(req));
  }

  @Patch('kots/:kotId/bump')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT bumped successfully')
  @ApiOperation({ summary: 'Bump a READY KOT from kitchen display' })
  @ApiOkResponse({ type: KotResponseDto })
  async bumpKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.bumpKot(kotId, actor, extractRequestMetadata(req));
  }

  @Patch('kots/:kotId/reject')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT rejected successfully')
  @ApiOperation({ summary: 'Reject a KOT with mandatory reason' })
  @ApiOkResponse({ type: KotResponseDto })
  async rejectKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @Body() dto: RejectKotDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.rejectKot(kotId, dto, actor, extractRequestMetadata(req));
  }

  @Post('kots/:kotId/refire')
  @Permissions('kitchen.manage_kot')
  @ResponseMessage('KOT refired successfully')
  @ApiOperation({ summary: 'Create a new KOT from a REJECTED KOT' })
  @ApiBody({ type: RefireKotDto, required: false })
  @ApiCreatedResponse({ type: KotResponseDto })
  async refireKot(
    @Param('kotId', ParseUUIDPipe) kotId: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: RefireKotDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<KotResponseDto> {
    return this.kotService.refireKot(kotId, dto ?? {}, actor, extractRequestMetadata(req));
  }
}
