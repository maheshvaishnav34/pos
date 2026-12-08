import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { IngredientUnit, Prisma } from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';

export class SubRecipeIngredientInputDto {
  @ApiProperty()
  @IsUUID()
  ingredientId!: string;

  @ApiProperty()
  @IsNumberString()
  quantity!: string;

  @ApiPropertyOptional({ enum: IngredientUnit })
  @IsOptional()
  @IsEnum(IngredientUnit)
  unit?: IngredientUnit;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  wastagePercent?: string;
}

export class UpsertSubRecipeDto {
  @ApiProperty()
  @IsString()
  @MaxLength(150)
  name!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  code!: string;

  @ApiProperty()
  @IsNumberString()
  yieldQty!: string;

  @ApiPropertyOptional({ enum: IngredientUnit })
  @IsOptional()
  @IsEnum(IngredientUnit)
  yieldUnit?: IngredientUnit;

  @ApiPropertyOptional({ default: '0' })
  @IsOptional()
  @IsNumberString()
  prepLossPercent?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prepInstructions?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ type: [SubRecipeIngredientInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SubRecipeIngredientInputDto)
  ingredients!: SubRecipeIngredientInputDto[];
}

@Injectable()
export class SubRecipesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async listSubRecipes(businessId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.subRecipe.findMany({
      where: { businessId },
      include: {
        ingredients: {
          include: { ingredient: { select: { id: true, name: true, code: true, unit: true, standardCost: true } } },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createSubRecipe(businessId: string, dto: UpsertSubRecipeDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.subRecipe.findUnique({
      where: { businessId_code: { businessId, code } },
    });
    if (existing) throw new BadRequestException(`Sub-recipe code ${code} already exists`);

    const ingIds = dto.ingredients.map((i) => i.ingredientId);
    const dbIngs = await this.prisma.ingredient.findMany({
      where: { id: { in: ingIds }, businessId },
      select: { id: true, standardCost: true },
    });
    const costMap = new Map(dbIngs.map((i) => [i.id, i.standardCost]));

    let totalCost = new Prisma.Decimal(0);
    for (const item of dto.ingredients) {
      const unitCost = costMap.get(item.ingredientId) ?? new Prisma.Decimal(0);
      totalCost = totalCost.add(unitCost.mul(new Prisma.Decimal(item.quantity)));
    }

    return this.prisma.subRecipe.create({
      data: {
        businessId,
        name: dto.name.trim(),
        code,
        yieldQty: new Prisma.Decimal(dto.yieldQty),
        yieldUnit: dto.yieldUnit ?? IngredientUnit.KG,
        prepLossPercent: new Prisma.Decimal(dto.prepLossPercent ?? '0'),
        prepInstructions: dto.prepInstructions ?? null,
        standardCost: totalCost.toDecimalPlaces(4),
        isActive: dto.isActive ?? true,
        ingredients: {
          create: dto.ingredients.map((i) => ({
            ingredientId: i.ingredientId,
            quantity: new Prisma.Decimal(i.quantity),
            unit: i.unit ?? IngredientUnit.KG,
            wastagePercent: new Prisma.Decimal(i.wastagePercent ?? '0'),
          })),
        },
      },
      include: { ingredients: { include: { ingredient: true } } },
    });
  }

  async deleteSubRecipe(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const found = await this.prisma.subRecipe.findFirst({ where: { id, businessId } });
    if (!found) throw new NotFoundException('Sub-recipe not found');
    await this.prisma.subRecipe.delete({ where: { id } });
    return { deleted: true };
  }

  async listStockBatches(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    return this.prisma.stockBatch.findMany({
      where: { outletId },
      include: { ingredient: { select: { id: true, name: true, code: true, unit: true } } },
      orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }],
      take: 200,
    });
  }
}
