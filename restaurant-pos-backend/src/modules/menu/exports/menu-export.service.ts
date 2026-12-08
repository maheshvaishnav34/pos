import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { serializeCsv } from '../imports/csv.util.js';
import type { MenuCsvExportResult } from '../interfaces/menu-common.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney } from '../pricing/decimal-money.util.js';
import type { ExportMenuQueryDto } from './dto/export.dto.js';

const EXPORT_HEADERS = [
  'category',
  'name',
  'description',
  'sku',
  'shortCode',
  'barcode',
  'itemType',
  'basePrice',
  'taxClassCode',
  'sortOrder',
  'status',
  'variantName',
  'variantSku',
  'variantPrice',
];

@Injectable()
export class MenuExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async exportCsv(
    query: ExportMenuQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuCsvExportResult> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const includeVariants = query.includeVariants ?? true;
    const items = await this.prisma.menuItem.findMany({
      where: {
        businessId,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      },
      include: {
        category: { select: { name: true } },
        variants: {
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
    });

    const rows: Array<Array<string | number | null>> = [];
    for (const item of items) {
      if (includeVariants && item.variants.length > 0) {
        for (const variant of item.variants) {
          rows.push([
            item.category.name,
            item.name,
            item.description,
            item.sku,
            item.shortCode,
            item.barcode,
            item.itemType,
            formatDecimalMoney(item.basePrice),
            item.taxClassCode,
            item.sortOrder,
            item.status,
            variant.name,
            variant.sku,
            formatDecimalMoney(variant.price),
          ]);
        }
      } else {
        rows.push([
          item.category.name,
          item.name,
          item.description,
          item.sku,
          item.shortCode,
          item.barcode,
          item.itemType,
          formatDecimalMoney(item.basePrice),
          item.taxClassCode,
          item.sortOrder,
          item.status,
          null,
          null,
          null,
        ]);
      }
    }

    const csvContent = serializeCsv(EXPORT_HEADERS, rows);

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.CSV_EXPORTED',
      targetType: 'BUSINESS',
      targetId: businessId,
      metadata: {
        rowCount: rows.length,
        categoryId: query.categoryId ?? null,
      },
      meta,
    });

    return {
      fileName: `menu-export-${businessId.slice(0, 8)}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      rowCount: rows.length,
      csvContent,
    };
  }
}
