import { Controller, Get, Post, Param, Body, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { RecipesService } from './recipes.service.js';
import type { SetRecipeDto } from '../dto/ingredient.dto.js';

@Controller('businesses/:businessId/ingredients/:menuItemId/recipe')
export class RecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Get()
  @Permissions('recipes.view')
  getRecipe(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.recipesService.getRecipe(businessId, menuItemId, actor);
  }

  @Post()
  @Permissions('recipes.manage')
  setRecipe(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @Body() dto: SetRecipeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.recipesService.setRecipe(businessId, menuItemId, dto, actor);
  }

  @Get('cost')
  @Permissions('recipes.view')
  getRecipeCost(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('menuItemId', ParseUUIDPipe) menuItemId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.recipesService.getRecipeCost(businessId, menuItemId, actor);
  }
}
