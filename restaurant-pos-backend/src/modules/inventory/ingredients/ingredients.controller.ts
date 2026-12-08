import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { IngredientsService } from './ingredients.service.js';
import type {
  CreateIngredientDto,
  UpdateIngredientDto,
  ListIngredientsQueryDto,
} from '../dto/ingredient.dto.js';

@Controller('businesses/:businessId/ingredients')
export class IngredientsController {
  constructor(private readonly ingredientsService: IngredientsService) {}

  @Post()
  @Permissions('inventory.manage')
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateIngredientDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ingredientsService.create(businessId, dto, actor);
  }

  @Get()
  @Permissions('inventory.view')
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListIngredientsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ingredientsService.findAll(businessId, query, actor);
  }

  @Get(':id')
  @Permissions('inventory.view')
  findOne(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ingredientsService.findOne(businessId, id, actor);
  }

  @Patch(':id')
  @Permissions('inventory.manage')
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIngredientDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ingredientsService.update(businessId, id, dto, actor);
  }

  @Delete(':id')
  @Permissions('inventory.manage')
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ingredientsService.remove(businessId, id, actor);
  }
}
