import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
} from '../dto/supplier.dto.js';
import { SuppliersService } from './suppliers.service.js';

@Controller('businesses/:businessId/suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Post()
  @Permissions('suppliers.manage')
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.suppliersService.create(businessId, dto, actor);
  }

  @Get()
  @Permissions('suppliers.view')
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListSuppliersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.suppliersService.findAll(businessId, query, actor);
  }

  @Get(':id')
  @Permissions('suppliers.view')
  findOne(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.suppliersService.findOne(businessId, id, actor);
  }

  @Patch(':id')
  @Permissions('suppliers.manage')
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.suppliersService.update(businessId, id, dto, actor);
  }

  @Delete(':id')
  @Permissions('suppliers.manage')
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.suppliersService.remove(businessId, id, actor);
  }
}
