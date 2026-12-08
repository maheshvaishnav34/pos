import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { SetRecipeDto } from '../dto/ingredient.dto.js';

@Injectable()
export class RecipesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async getRecipe(businessId: string, menuItemId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.assertMenuItemInBusiness(businessId, menuItemId);

    const ingredients = await this.prisma.recipeIngredient.findMany({
      where: { menuItemId },
      include: { ingredient: true },
    });

    return { menuItemId, ingredients };
  }

  async setRecipe(
    businessId: string,
    menuItemId: string,
    dto: SetRecipeDto,
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.assertMenuItemInBusiness(businessId, menuItemId);

    return this.prisma.$transaction(async (tx) => {
      // delete existing recipe for this menu item
      await tx.recipeIngredient.deleteMany({ where: { menuItemId } });

      const data = dto.ingredients.map((item) => ({
        menuItemId,
        ingredientId: item.ingredientId,
        quantity: new Prisma.Decimal(item.quantity),
        unit: item.unit,
        yieldPercent:
          item.yieldPercent !== undefined
            ? new Prisma.Decimal(item.yieldPercent)
            : new Prisma.Decimal('100'),
        wastagePercent:
          item.wastagePercent !== undefined
            ? new Prisma.Decimal(item.wastagePercent)
            : new Prisma.Decimal('0'),
        notes: item.notes ?? null,
      }));

      await tx.recipeIngredient.createMany({ data });

      return tx.recipeIngredient.findMany({
        where: { menuItemId },
        include: { ingredient: true },
      });
    });
  }

  async getRecipeCost(businessId: string, menuItemId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.assertMenuItemInBusiness(businessId, menuItemId);

    const ingredients = await this.prisma.recipeIngredient.findMany({
      where: { menuItemId },
      include: {
        ingredient: { select: { standardCost: true, name: true, unit: true } },
        subRecipe: { select: { standardCost: true, name: true, yieldQty: true } },
      },
    });

    let totalCost = new Prisma.Decimal('0');
    const lines = ingredients.map((ri) => {
      const hundred = new Prisma.Decimal('100');
      const effectiveQty = ri.quantity
        .mul(ri.yieldPercent.div(hundred))
        .mul(new Prisma.Decimal('1').add(ri.wastagePercent.div(hundred)));
      const unitCost =
        ri.ingredient?.standardCost ??
        (ri.subRecipe && ri.subRecipe.yieldQty.gt(0)
          ? ri.subRecipe.standardCost.div(ri.subRecipe.yieldQty)
          : new Prisma.Decimal('0'));
      const lineCost = effectiveQty.mul(unitCost);
      totalCost = totalCost.add(lineCost);
      return {
        ingredientId: ri.ingredientId,
        subRecipeId: ri.subRecipeId,
        name: ri.ingredient?.name ?? ri.subRecipe?.name ?? 'Unknown',
        quantity: ri.quantity,
        unit: ri.unit,
        yieldPercent: ri.yieldPercent,
        wastagePercent: ri.wastagePercent,
        effectiveQty,
        standardCostPerUnit: unitCost,
        lineCost,
      };
    });

    return { menuItemId, totalCost, lines };
  }

  private async assertMenuItemInBusiness(businessId: string, menuItemId: string) {
    const item = await this.prisma.menuItem.findFirst({
      where: { id: menuItemId, businessId },
      select: { id: true },
    });
    if (!item) throw new NotFoundException(`MenuItem ${menuItemId} not found in this business`);
  }
}
