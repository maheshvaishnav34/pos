import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { ComboSelectionMode, MenuRecordStatus, Prisma } from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { PaginatedMenuResult } from '../interfaces/menu-common.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import {
  addDecimalMoney,
  formatDecimalMoney,
  parseNonNegativeDecimal,
} from '../pricing/decimal-money.util.js';
import type {
  ComboItemInputDto,
  ComboResponseDto,
  CreateComboDto,
  ListCombosQueryDto,
  UpdateComboDto,
} from './dto/combo.dto.js';

const comboInclude = {
  items: {
    include: {
      menuItem: { select: { id: true, name: true } },
      variant: { select: { id: true, name: true } },
    },
    orderBy: [{ sortOrder: 'asc' as const }],
  },
} satisfies Prisma.ComboInclude;

type ComboWithItems = Prisma.ComboGetPayload<{ include: typeof comboInclude }>;

function toComboResponse(combo: ComboWithItems): ComboResponseDto {
  return {
    id: combo.id,
    businessId: combo.businessId,
    name: combo.name,
    description: combo.description,
    image: combo.image,
    comboPrice: formatDecimalMoney(combo.comboPrice),
    sortOrder: combo.sortOrder,
    status: combo.status,
    items: combo.items.map((ci) => ({
      id: ci.id,
      menuItemId: ci.menuItemId,
      menuItemName: ci.menuItem.name,
      variantId: ci.variantId,
      variantName: ci.variant?.name ?? null,
      groupName: ci.groupName,
      selectionMode: ci.selectionMode,
      isSelectable: ci.isSelectable,
      quantity: ci.quantity,
      additionalPrice: formatDecimalMoney(ci.additionalPrice),
      sortOrder: ci.sortOrder,
    })),
    createdAt: combo.createdAt,
    updatedAt: combo.updatedAt,
  };
}

@Injectable()
export class CombosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async create(
    dto: CreateComboDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ComboResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    await this.validateComboItems(businessId, dto.items);
    const comboPrice = parseNonNegativeDecimal(dto.comboPrice, 'comboPrice');

    const created = await this.prisma.$transaction(async (tx) => {
      const combo = await tx.combo.create({
        data: {
          businessId,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          image: dto.image?.trim() ?? null,
          comboPrice,
          sortOrder: dto.sortOrder ?? 0,
          status: dto.status ?? MenuRecordStatus.ACTIVE,
        },
      });

      await tx.comboItem.createMany({
        data: dto.items.map((item, idx) => ({
          comboId: combo.id,
          menuItemId: item.menuItemId,
          variantId: item.variantId ?? null,
          groupName: item.groupName?.trim() ?? null,
          selectionMode: item.selectionMode ?? ComboSelectionMode.REQUIRED,
          isSelectable: item.isSelectable ?? true,
          quantity: item.quantity ?? 1,
          additionalPrice: parseNonNegativeDecimal(item.additionalPrice ?? '0', 'additionalPrice'),
          sortOrder: item.sortOrder ?? idx,
        })),
      });

      return tx.combo.findUniqueOrThrow({
        where: { id: combo.id },
        include: comboInclude,
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.COMBO_CREATED',
      targetType: 'COMBO',
      targetId: created.id,
      metadata: { name: created.name, comboPrice: formatDecimalMoney(created.comboPrice) },
      meta,
    });

    return toComboResponse(created);
  }

  async list(
    query: ListCombosQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PaginatedMenuResult<ComboResponseDto>> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ComboWhereInput = { businessId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [combos, total] = await Promise.all([
      this.prisma.combo.findMany({
        where,
        include: comboInclude,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.combo.count({ where }),
    ]);

    return {
      items: combos.map(toComboResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getById(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ComboResponseDto> {
    const combo = await this.prisma.combo.findUnique({
      where: { id },
      include: comboInclude,
    });
    if (!combo) {
      throw new NotFoundException('Combo not found');
    }

    await this.menuContext.assertBusinessAccess(actor, combo.businessId, false, meta);
    return toComboResponse(combo);
  }

  async update(
    id: string,
    dto: UpdateComboDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ComboResponseDto> {
    const existing = await this.prisma.combo.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Combo not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (dto.items !== undefined) {
      await this.validateComboItems(existing.businessId, dto.items);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.combo.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description ? dto.description.trim() : null }
            : {}),
          ...(dto.image !== undefined ? { image: dto.image ? dto.image.trim() : null } : {}),
          ...(dto.comboPrice !== undefined
            ? { comboPrice: parseNonNegativeDecimal(dto.comboPrice, 'comboPrice') }
            : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
      });

      if (dto.items !== undefined) {
        await tx.comboItem.deleteMany({ where: { comboId: id } });
        await tx.comboItem.createMany({
          data: dto.items.map((item, idx) => ({
            comboId: id,
            menuItemId: item.menuItemId,
            variantId: item.variantId ?? null,
            groupName: item.groupName?.trim() ?? null,
            selectionMode: item.selectionMode ?? ComboSelectionMode.REQUIRED,
            isSelectable: item.isSelectable ?? true,
            quantity: item.quantity ?? 1,
            additionalPrice: parseNonNegativeDecimal(
              item.additionalPrice ?? '0',
              'additionalPrice',
            ),
            sortOrder: item.sortOrder ?? idx,
          })),
        });
      }

      return tx.combo.findUniqueOrThrow({
        where: { id },
        include: comboInclude,
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.COMBO_UPDATED',
      targetType: 'COMBO',
      targetId: id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toComboResponse(updated);
  }

  evaluateComboSelections(
    combo: Pick<ComboResponseDto, 'name' | 'comboPrice' | 'items'>,
    selectedComboItemIds: string[],
  ): { totalPrice: string } {
    const selectedSet = new Set(selectedComboItemIds);
    const byId = new Map(combo.items.map((item) => [item.id, item]));

    for (const id of selectedSet) {
      if (!byId.has(id)) {
        throw new BadRequestException(`Combo item ${id} does not belong to combo '${combo.name}'`);
      }
    }

    for (const item of combo.items) {
      if (item.selectionMode === ComboSelectionMode.REQUIRED && !selectedSet.has(item.id)) {
        throw new BadRequestException(`Required combo selection '${item.menuItemName}' is missing`);
      }
    }

    let total = new Prisma.Decimal(combo.comboPrice);
    for (const id of selectedSet) {
      const item = byId.get(id)!;
      total = addDecimalMoney(total, item.additionalPrice);
    }

    return { totalPrice: formatDecimalMoney(total) };
  }

  private async validateComboItems(businessId: string, items: ComboItemInputDto[]): Promise<void> {
    const uniqueItemIds = Array.from(new Set(items.map((i) => i.menuItemId)));
    const foundItems = await this.prisma.menuItem.findMany({
      where: { id: { in: uniqueItemIds }, businessId },
      select: { id: true },
    });

    if (foundItems.length !== uniqueItemIds.length) {
      throw new BadRequestException(
        'One or more combo menu items do not exist or belong to another business',
      );
    }

    const variantIds = Array.from(
      new Set(items.map((i) => i.variantId).filter((id): id is string => Boolean(id))),
    );
    if (variantIds.length > 0) {
      const foundVariants = await this.prisma.menuItemVariant.findMany({
        where: { id: { in: variantIds }, businessId },
        select: { id: true, menuItemId: true },
      });
      const variantMap = new Map(foundVariants.map((v) => [v.id, v.menuItemId]));

      for (const entry of items) {
        if (entry.variantId) {
          if (variantMap.get(entry.variantId) !== entry.menuItemId) {
            throw new BadRequestException(
              `Variant ${entry.variantId} does not belong to menu item ${entry.menuItemId}`,
            );
          }
        }
      }
    }
  }
}
