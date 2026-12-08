import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { trimString } from '../../../../common/utils/query.util.js';
import {
  MenuImportStatus,
  MenuItemType,
  MenuRecordStatus,
} from '../../../../generated/prisma/enums.js';

export class PreviewMenuImportDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ example: 'spring-menu.csv' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  fileName?: string;

  @ApiPropertyOptional({
    description: 'Raw CSV text when not sending a multipart file',
    example: 'category,name,sku,basePrice,itemType\nStarters,Paneer Tikka,STR-001,249.00,VEG',
  })
  @IsOptional()
  @IsString()
  csvContent?: string;
}

export class CommitMenuImportDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  importJobId!: string;

  @ApiPropertyOptional({
    default: false,
    description: 'When false (default), commit is blocked if any row failed validation',
  })
  @IsOptional()
  @IsBoolean()
  skipErrors?: boolean;
}

export interface CsvImportRowError {
  rowNumber: number;
  field: string;
  message: string;
}

export interface ValidatedCsvMenuRow {
  rowNumber: number;
  categoryName: string;
  name: string;
  description: string | null;
  sku: string | null;
  shortCode: string | null;
  barcode: string | null;
  itemType: MenuItemType;
  basePrice: string;
  taxClassCode: string | null;
  sortOrder: number;
  status: MenuRecordStatus;
  variantName: string | null;
  variantSku: string | null;
  variantPrice: string | null;
}

export class MenuImportPreviewResponseDto {
  @ApiProperty()
  importJobId!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  fileName!: string;

  @ApiProperty({ enum: MenuImportStatus })
  status!: MenuImportStatus;

  @ApiProperty()
  totalRows!: number;

  @ApiProperty()
  validRows!: number;

  @ApiProperty()
  errorRows!: number;

  @ApiProperty()
  canCommit!: boolean;

  @ApiProperty({ type: [Object] })
  errors!: CsvImportRowError[];

  @ApiProperty({ type: [Object] })
  previewRows!: ValidatedCsvMenuRow[];
}

export class MenuImportCommitResponseDto {
  @ApiProperty()
  importJobId!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty({ enum: MenuImportStatus })
  status!: MenuImportStatus;

  @ApiProperty()
  createdCategories!: number;

  @ApiProperty()
  createdItems!: number;

  @ApiProperty()
  createdVariants!: number;

  @ApiProperty()
  committedAt!: Date;
}
