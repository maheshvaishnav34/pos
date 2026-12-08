import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope, RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { SubRecipesService, UpsertSubRecipeDto } from './sub-recipes.service.js';

@ApiTags('Sub-Recipes & FIFO Stock Batches')
@ApiBearerAuth('access-token')
@Controller()
export class SubRecipesController {
  constructor(private readonly subRecipesService: SubRecipesService) {}

  @Get('businesses/:businessId/sub-recipes')
  @Permissions('recipes.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Sub-recipes retrieved successfully')
  @ApiOperation({ summary: 'List multi-stage sub-recipes / semi-finished preparations' })
  listSubRecipes(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subRecipesService.listSubRecipes(businessId, actor);
  }

  @Post('businesses/:businessId/sub-recipes')
  @Permissions('recipes.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Sub-recipe created successfully')
  @ApiOperation({ summary: 'Create a multi-stage sub-recipe with yield and prep loss' })
  createSubRecipe(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: UpsertSubRecipeDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subRecipesService.createSubRecipe(businessId, dto, actor);
  }

  @Delete('businesses/:businessId/sub-recipes/:id')
  @Permissions('recipes.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Sub-recipe deleted')
  @ApiOperation({ summary: 'Delete a sub-recipe' })
  deleteSubRecipe(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subRecipesService.deleteSubRecipe(businessId, id, actor);
  }

  @Get('outlets/:outletId/stock-batches')
  @Permissions('inventory.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Stock batches retrieved successfully')
  @ApiOperation({ summary: 'List FIFO stock batches with expiry dates for an outlet' })
  listStockBatches(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subRecipesService.listStockBatches(outletId, actor);
  }
}
