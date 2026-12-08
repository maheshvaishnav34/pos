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
import { CreateReservationDto } from '../dto/create-reservation.dto.js';
import {
  CancelReservationDto,
  CompleteReservationDto,
  ListReservationsQueryDto,
  SeatReservationDto,
} from '../dto/reservation-actions.dto.js';
import { ReservationResponseDto } from '../dto/reservation-response.dto.js';
import { UpdateReservationDto } from '../dto/update-reservation.dto.js';
import type { PaginatedReservationsResult } from '../interfaces/reservation.interface.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('Reservations & Waitlist')
@ApiBearerAuth('access-token')
@Controller('outlets/:outletId/reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @Permissions('reservations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation created successfully')
  @ApiOperation({ summary: 'Create a table reservation or waitlist entry' })
  @ApiCreatedResponse({ type: ReservationResponseDto })
  async create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateReservationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.createReservation(
      outletId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Get()
  @Permissions('reservations.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservations retrieved successfully')
  @ApiOperation({ summary: 'List reservations with date, status, table, and waitlist filters' })
  @ApiOkResponse({ type: [ReservationResponseDto] })
  async list(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListReservationsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedReservationsResult> {
    return this.reservationsService.listReservations(outletId, query, actor);
  }

  @Get('waitlist')
  @Permissions('reservations.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Waitlist retrieved successfully')
  @ApiOperation({ summary: 'List waitlist entries ordered by waitlist position' })
  @ApiOkResponse({ type: [ReservationResponseDto] })
  async waitlist(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ReservationResponseDto[]> {
    return this.reservationsService.getWaitlist(outletId, actor);
  }

  @Get(':id')
  @Permissions('reservations.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation details retrieved successfully')
  @ApiOperation({ summary: 'Get reservation details by ID' })
  @ApiOkResponse({ type: ReservationResponseDto })
  async findOne(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.getReservationById(outletId, id, actor);
  }

  @Patch(':id')
  @Permissions('reservations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation updated successfully')
  @ApiOperation({ summary: 'Update reservation details, table assignment, or waitlist order' })
  @ApiOkResponse({ type: ReservationResponseDto })
  async update(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.updateReservation(
      outletId,
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id/confirm')
  @Permissions('reservations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation confirmed successfully')
  @ApiOperation({ summary: 'Confirm a pending reservation' })
  @ApiOkResponse({ type: ReservationResponseDto })
  async confirm(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.confirmReservation(
      outletId,
      id,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id/seat')
  @Permissions('reservations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation seated successfully')
  @ApiOperation({ summary: 'Seat reservation at a table and atomically mark table OCCUPIED' })
  @ApiBody({ type: SeatReservationDto, required: false })
  @ApiOkResponse({ type: ReservationResponseDto })
  async seat(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: SeatReservationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.seatReservation(
      outletId,
      id,
      dto ?? {},
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id/complete')
  @Permissions('reservations.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation completed successfully')
  @ApiOperation({ summary: 'Complete reservation and transition table status' })
  @ApiBody({ type: CompleteReservationDto, required: false })
  @ApiOkResponse({ type: ReservationResponseDto })
  async complete(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: CompleteReservationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.completeReservation(
      outletId,
      id,
      dto ?? {},
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id/cancel')
  @Permissions('reservations.cancel')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation cancelled successfully')
  @ApiOperation({ summary: 'Cancel reservation with optional reason' })
  @ApiBody({ type: CancelReservationDto, required: false })
  @ApiOkResponse({ type: ReservationResponseDto })
  async cancel(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: CancelReservationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.cancelReservation(
      outletId,
      id,
      dto ?? {},
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id/no-show')
  @Permissions('reservations.cancel')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Reservation marked as no-show')
  @ApiOperation({ summary: 'Mark a pending or confirmed reservation as NO_SHOW' })
  @ApiOkResponse({ type: ReservationResponseDto })
  async noShow(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ReservationResponseDto> {
    return this.reservationsService.markNoShow(outletId, id, actor, extractRequestMetadata(req));
  }
}
