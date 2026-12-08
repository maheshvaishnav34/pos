import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { CreateGrnDto, ListGrnQueryDto } from '../dto/purchase-order.dto.js';
import { GrnService } from './grn.service.js';

@Controller('outlets/:outletId/grn')
export class OutletGrnController {
  constructor(private readonly grnService: GrnService) {}

  @Post()
  @Permissions('grn.manage')
  create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateGrnDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.grnService.create(outletId, dto, actor);
  }

  @Get()
  @Permissions('grn.view')
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListGrnQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.grnService.findAll(outletId, query, actor);
  }

  @Get(':id')
  @Permissions('grn.view')
  findOne(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.grnService.findOne(outletId, id, actor);
  }
}

@Controller('grn')
export class GrnActionsController {
  constructor(private readonly grnService: GrnService) {}

  @Patch(':id/confirm')
  @Permissions('grn.manage')
  confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.grnService.confirm(id, actor);
  }
}
