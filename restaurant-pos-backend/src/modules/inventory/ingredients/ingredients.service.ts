import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type {
  CreateIngredientDto,
  UpdateIngredientDto,
  ListIngredientsQueryDto,
} from '../dto/ingredient.dto.js';

@Injectable()
export class IngredientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async create(businessId: string, dto: CreateIngredientDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.ingredient.findFirst({
      where: { businessId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Ingredient code '${dto.code}' already exists in this business`);
    }

    return this.prisma.ingredient.create({
      data: {
        businessId,
        name: dto.name,
        code: dto.code,
        description: dto.description,
        unit: dto.unit,
        categoryCode: dto.categoryCode,
        reorderLevel:
          dto.reorderLevel !== undefined
            ? new Prisma.Decimal(dto.reorderLevel)
            : new Prisma.Decimal('0'),
        reorderQty:
          dto.reorderQty !== undefined
            ? new Prisma.Decimal(dto.reorderQty)
            : new Prisma.Decimal('0'),
        standardCost:
          dto.standardCost !== undefined
            ? new Prisma.Decimal(dto.standardCost)
            : new Prisma.Decimal('0'),
      },
    });
  }

  async findAll(businessId: string, query: ListIngredientsQueryDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.IngredientWhereInput = { businessId };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.categoryCode) where.categoryCode = query.categoryCode;

    const [items, total] = await Promise.all([
      this.prisma.ingredient.findMany({
        where,
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.ingredient.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.getOrThrow(businessId, id);
  }

  async update(businessId: string, id: string, dto: UpdateIngredientDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.getOrThrow(businessId, id);

    return this.prisma.ingredient.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.unit !== undefined && { unit: dto.unit }),
        ...(dto.categoryCode !== undefined && { categoryCode: dto.categoryCode }),
        ...(dto.reorderLevel !== undefined && {
          reorderLevel: new Prisma.Decimal(dto.reorderLevel),
        }),
        ...(dto.reorderQty !== undefined && { reorderQty: new Prisma.Decimal(dto.reorderQty) }),
        ...(dto.standardCost !== undefined && {
          standardCost: new Prisma.Decimal(dto.standardCost),
        }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async remove(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const ingredient = await this.getOrThrow(businessId, id);

    // Soft-delete by deactivating
    return this.prisma.ingredient.update({
      where: { id: ingredient.id },
      data: { isActive: false },
    });
  }

  private async getOrThrow(businessId: string, id: string) {
    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id, businessId },
    });
    if (!ingredient) {
      throw new NotFoundException(`Ingredient ${id} not found`);
    }
    return ingredient;
  }
}
