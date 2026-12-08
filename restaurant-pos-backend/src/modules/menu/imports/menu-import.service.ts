import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuImportStatus,
  MenuItemType,
  MenuRecordStatus,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { UploadedBinaryFile } from '../interfaces/menu-storage.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import { parseCsvTable } from './csv.util.js';
import type {
  CommitMenuImportDto,
  CsvImportRowError,
  MenuImportCommitResponseDto,
  MenuImportPreviewResponseDto,
  PreviewMenuImportDto,
  ValidatedCsvMenuRow,
} from './dto/import.dto.js';

const ITEM_TYPES = new Set<string>(Object.values(MenuItemType));
const RECORD_STATUSES = new Set<string>(Object.values(MenuRecordStatus));

@Injectable()
export class MenuImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async preview(
    dto: PreviewMenuImportDto,
    file: UploadedBinaryFile | undefined,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuImportPreviewResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    let csvText = dto.csvContent;
    let fileName = dto.fileName?.trim() || 'menu-import.csv';

    if (file) {
      const lowerName = file.originalname.toLowerCase();
      const allowedMime = new Set([
        'text/csv',
        'application/csv',
        'application/vnd.ms-excel',
        'text/plain',
      ]);
      if (!allowedMime.has(file.mimetype) && !lowerName.endsWith('.csv')) {
        throw new BadRequestException('Only UTF-8 CSV files are accepted for menu import');
      }
      csvText = file.buffer.toString('utf8');
      fileName = file.originalname;
    }

    if (!csvText || csvText.trim().length === 0) {
      throw new BadRequestException('Provide either a CSV file upload or csvContent');
    }

    const parsed = parseCsvTable(csvText);

    const [existingItems, existingVariants] = await Promise.all([
      this.prisma.menuItem.findMany({
        where: { businessId },
        select: { sku: true, barcode: true },
      }),
      this.prisma.menuItemVariant.findMany({
        where: { businessId, sku: { not: null } },
        select: { sku: true },
      }),
    ]);

    const dbSkus = new Set(existingItems.map((i) => i.sku).filter((v): v is string => Boolean(v)));
    const dbBarcodes = new Set(
      existingItems.map((i) => i.barcode).filter((v): v is string => Boolean(v)),
    );
    const dbVariantSkus = new Set(
      existingVariants.map((v) => v.sku).filter((v): v is string => Boolean(v)),
    );

    const seenItemSkus = new Set<string>();
    const seenBarcodes = new Set<string>();
    const seenVariantSkus = new Set<string>();

    const errors: CsvImportRowError[] = [];
    const validRows: ValidatedCsvMenuRow[] = [];

    for (const row of parsed.rows) {
      const v = row.values;
      const rowErrorsBefore = errors.length;

      const categoryName = (v['category'] || v['categoryname'] || '').trim();
      if (categoryName.length < 2 || categoryName.length > 150) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'category',
          message: 'category must be between 2 and 150 characters',
        });
      }

      const name = (v['name'] || v['itemname'] || '').trim();
      if (name.length < 2 || name.length > 150) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'name',
          message: 'name must be between 2 and 150 characters',
        });
      }

      const rawPrice = (v['baseprice'] || v['price'] || '').trim();
      let formattedPrice = '0.00';
      if (!rawPrice) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'basePrice',
          message: 'basePrice is required',
        });
      } else {
        try {
          formattedPrice = formatDecimalMoney(parseNonNegativeDecimal(rawPrice, 'basePrice'));
        } catch (err) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'basePrice',
            message: err instanceof Error ? err.message : 'Invalid basePrice',
          });
        }
      }

      const rawItemType = (v['itemtype'] || v['type'] || MenuItemType.VEG).trim().toUpperCase();
      let itemType: MenuItemType = MenuItemType.VEG;
      if (!ITEM_TYPES.has(rawItemType)) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'itemType',
          message: `itemType must be one of ${[...ITEM_TYPES].join(', ')}`,
        });
      } else {
        itemType = rawItemType as MenuItemType;
      }

      const rawStatus = (v['status'] || MenuRecordStatus.ACTIVE).trim().toUpperCase();
      let status: MenuRecordStatus = MenuRecordStatus.ACTIVE;
      if (!RECORD_STATUSES.has(rawStatus)) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'status',
          message: `status must be one of ${[...RECORD_STATUSES].join(', ')}`,
        });
      } else {
        status = rawStatus as MenuRecordStatus;
      }

      const rawSortOrder = (v['sortorder'] || '0').trim();
      const sortOrder = Number(rawSortOrder);
      if (!Number.isInteger(sortOrder) || sortOrder < 0) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'sortOrder',
          message: 'sortOrder must be a non-negative integer',
        });
      }

      const rawSku = (v['sku'] || '').trim().toUpperCase();
      const sku = rawSku.length > 0 ? rawSku : null;
      if (sku) {
        if (sku.length > 64) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'sku',
            message: 'sku cannot exceed 64 characters',
          });
        } else if (dbSkus.has(sku)) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'sku',
            message: `Duplicate SKU '${sku}' already exists in this business`,
          });
        } else if (seenItemSkus.has(sku)) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'sku',
            message: `Duplicate SKU '${sku}' appears multiple times in this CSV`,
          });
        } else {
          seenItemSkus.add(sku);
        }
      }

      const rawBarcode = (v['barcode'] || '').trim();
      const barcode = rawBarcode.length > 0 ? rawBarcode : null;
      if (barcode) {
        if (barcode.length > 64) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'barcode',
            message: 'barcode cannot exceed 64 characters',
          });
        } else if (dbBarcodes.has(barcode)) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'barcode',
            message: `Duplicate barcode '${barcode}' already exists in this business`,
          });
        } else if (seenBarcodes.has(barcode)) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'barcode',
            message: `Duplicate barcode '${barcode}' appears multiple times in this CSV`,
          });
        } else {
          seenBarcodes.add(barcode);
        }
      }

      const rawVariantName = (v['variantname'] || '').trim();
      const variantName = rawVariantName.length > 0 ? rawVariantName : null;
      const rawVariantSku = (v['variantsku'] || '').trim().toUpperCase();
      const variantSku = rawVariantSku.length > 0 ? rawVariantSku : null;
      const rawVariantPrice = (v['variantprice'] || '').trim();
      let variantPrice: string | null = null;

      if (variantName) {
        if (variantName.length > 120) {
          errors.push({
            rowNumber: row.rowNumber,
            field: 'variantName',
            message: 'variantName cannot exceed 120 characters',
          });
        }
        if (!rawVariantPrice) {
          variantPrice = formattedPrice;
        } else {
          try {
            variantPrice = formatDecimalMoney(
              parseNonNegativeDecimal(rawVariantPrice, 'variantPrice'),
            );
          } catch (err) {
            errors.push({
              rowNumber: row.rowNumber,
              field: 'variantPrice',
              message: err instanceof Error ? err.message : 'Invalid variantPrice',
            });
          }
        }
        if (variantSku) {
          if (dbVariantSkus.has(variantSku)) {
            errors.push({
              rowNumber: row.rowNumber,
              field: 'variantSku',
              message: `Duplicate variant SKU '${variantSku}' already exists in this business`,
            });
          } else if (seenVariantSkus.has(variantSku)) {
            errors.push({
              rowNumber: row.rowNumber,
              field: 'variantSku',
              message: `Duplicate variant SKU '${variantSku}' appears multiple times in this CSV`,
            });
          } else {
            seenVariantSkus.add(variantSku);
          }
        }
      }

      if (errors.length === rowErrorsBefore) {
        validRows.push({
          rowNumber: row.rowNumber,
          categoryName,
          name,
          description: (v['description'] || '').trim() || null,
          sku,
          shortCode: (v['shortcode'] || '').trim() || null,
          barcode,
          itemType,
          basePrice: formattedPrice,
          taxClassCode: (v['taxclasscode'] || '').trim() || null,
          sortOrder,
          status,
          variantName,
          variantSku,
          variantPrice,
        });
      }
    }

    const totalRows = parsed.rows.length;
    const errorRowNumbers = new Set(errors.map((e) => e.rowNumber));
    const errorRows = errorRowNumbers.size;

    const job = await this.prisma.menuImportJob.create({
      data: {
        businessId,
        fileName: fileName.slice(0, 255),
        status: MenuImportStatus.PREVIEWED,
        totalRows,
        validRows: validRows.length,
        errorRows,
        errors: errors as unknown as Prisma.InputJsonValue,
        parsedPayload: validRows as unknown as Prisma.InputJsonValue,
        summary: {
          headers: parsed.headers,
        },
        createdById: actor.id,
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.CSV_IMPORT_PREVIEWED',
      targetType: 'MENU_IMPORT_JOB',
      targetId: job.id,
      metadata: {
        fileName: job.fileName,
        totalRows,
        validRows: validRows.length,
        errorRows,
      },
      meta,
    });

    return {
      importJobId: job.id,
      businessId,
      fileName: job.fileName,
      status: job.status,
      totalRows,
      validRows: validRows.length,
      errorRows,
      canCommit: errorRows === 0 && validRows.length > 0,
      errors,
      previewRows: validRows,
    };
  }

  async commit(
    dto: CommitMenuImportDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuImportCommitResponseDto> {
    const job = await this.prisma.menuImportJob.findUnique({
      where: { id: dto.importJobId },
    });
    if (!job) {
      throw new NotFoundException('Menu import job not found');
    }

    await this.menuContext.assertBusinessAccess(actor, job.businessId, true, meta);

    if (job.status === MenuImportStatus.COMPLETED) {
      throw new ConflictException('Menu import job has already been committed');
    }
    if (job.status === MenuImportStatus.FAILED) {
      throw new BadRequestException('Failed import job cannot be committed; run a new preview');
    }

    const skipErrors = dto.skipErrors ?? false;
    if (job.errorRows > 0 && !skipErrors) {
      throw new BadRequestException({
        message: 'Import preview contains validation errors; fix CSV or pass skipErrors=true',
        errors: job.errors,
      });
    }

    const rows = Array.isArray(job.parsedPayload)
      ? (job.parsedPayload as unknown as ValidatedCsvMenuRow[])
      : [];
    if (rows.length === 0) {
      throw new BadRequestException('Import job has zero valid rows to commit');
    }

    let createdCategories = 0;
    let createdItems = 0;
    let createdVariants = 0;
    const committedAt = new Date();

    try {
      await this.prisma.$transaction(async (tx) => {
        const existingCategories = await tx.menuCategory.findMany({
          where: { businessId: job.businessId },
          select: { id: true, name: true },
        });
        const categoryByLowerName = new Map(
          existingCategories.map((c) => [c.name.trim().toLowerCase(), c.id]),
        );

        for (const row of rows) {
          const catKey = row.categoryName.trim().toLowerCase();
          let categoryId = categoryByLowerName.get(catKey);
          if (!categoryId) {
            const cat = await tx.menuCategory.create({
              data: {
                businessId: job.businessId,
                name: row.categoryName.trim(),
                status: MenuRecordStatus.ACTIVE,
              },
            });
            categoryId = cat.id;
            categoryByLowerName.set(catKey, categoryId);
            createdCategories += 1;
          }

          if (row.sku) {
            const clash = await tx.menuItem.findFirst({
              where: { businessId: job.businessId, sku: row.sku },
              select: { id: true },
            });
            if (clash) {
              throw new ConflictException(
                `Row ${row.rowNumber}: SKU '${row.sku}' already exists in business`,
              );
            }
          }

          if (row.barcode) {
            const clash = await tx.menuItem.findFirst({
              where: { businessId: job.businessId, barcode: row.barcode },
              select: { id: true },
            });
            if (clash) {
              throw new ConflictException(
                `Row ${row.rowNumber}: barcode '${row.barcode}' already exists in business`,
              );
            }
          }

          const createdItem = await tx.menuItem.create({
            data: {
              businessId: job.businessId,
              categoryId,
              name: row.name,
              description: row.description,
              sku: row.sku,
              shortCode: row.shortCode,
              barcode: row.barcode,
              itemType: row.itemType,
              basePrice: parseNonNegativeDecimal(row.basePrice, 'basePrice'),
              taxClassCode: row.taxClassCode,
              sortOrder: row.sortOrder,
              status: row.status,
            },
          });
          createdItems += 1;

          if (row.variantName && row.variantPrice !== null) {
            if (row.variantSku) {
              const vClash = await tx.menuItemVariant.findFirst({
                where: { businessId: job.businessId, sku: row.variantSku },
                select: { id: true },
              });
              if (vClash) {
                throw new ConflictException(
                  `Row ${row.rowNumber}: variant SKU '${row.variantSku}' already exists in business`,
                );
              }
            }
            await tx.menuItemVariant.create({
              data: {
                businessId: job.businessId,
                menuItemId: createdItem.id,
                name: row.variantName,
                sku: row.variantSku,
                price: parseNonNegativeDecimal(row.variantPrice, 'variantPrice'),
                status: MenuRecordStatus.ACTIVE,
              },
            });
            createdVariants += 1;
          }
        }

        await tx.menuImportJob.update({
          where: { id: job.id },
          data: {
            status: MenuImportStatus.COMPLETED,
            committedAt,
            summary: {
              createdCategories,
              createdItems,
              createdVariants,
            },
          },
        });
      });
    } catch (error) {
      await this.prisma.menuImportJob.update({
        where: { id: job.id },
        data: {
          status: MenuImportStatus.FAILED,
          summary: {
            failureReason: error instanceof Error ? error.message : 'Transaction failed',
          },
        },
      });
      throw error;
    }

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: job.businessId,
      action: 'MENU.CSV_IMPORT_COMMITTED',
      targetType: 'MENU_IMPORT_JOB',
      targetId: job.id,
      metadata: {
        createdCategories,
        createdItems,
        createdVariants,
      },
      meta,
    });

    return {
      importJobId: job.id,
      businessId: job.businessId,
      status: MenuImportStatus.COMPLETED,
      createdCategories,
      createdItems,
      createdVariants,
      committedAt,
    };
  }
}
