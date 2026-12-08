import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { trimString } from '../../../../common/utils/query.util.js';
import {
  MenuPublishOutletStatus,
  MenuPublishStatus,
  MenuVersionStatus,
} from '../../../../generated/prisma/enums.js';

export enum MenuPublishMergePolicy {
  PRESERVE_OVERRIDES = 'PRESERVE_OVERRIDES',
  OVERWRITE_ALL = 'OVERWRITE_ALL',
}

export class CreateMenuVersionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ example: 'Monsoon Menu v2' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  label?: string;

  @ApiPropertyOptional({ example: 'Added seasonal bowls and combo discounts' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  changeSummary?: string;
}

export class ListMenuVersionsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;
}

export class RestoreMenuVersionDto {
  @ApiPropertyOptional({ example: 'Rolled back post-festival pricing' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  changeSummary?: string;
}

export class PreviewMenuPublishDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  versionId?: string;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  outletIds?: string[];

  @ApiPropertyOptional({
    enum: MenuPublishMergePolicy,
    default: MenuPublishMergePolicy.PRESERVE_OVERRIDES,
  })
  @IsOptional()
  @IsEnum(MenuPublishMergePolicy)
  mergePolicy?: MenuPublishMergePolicy;
}

export class ExecuteMenuPublishDto extends PreviewMenuPublishDto {
  @ApiPropertyOptional({ example: 'Q3 Head Office Release' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  label?: string;

  @ApiPropertyOptional({ example: 'Pushing standardized pricing to Flagship outlets' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  changeSummary?: string;
}

export class RetryMenuPublishDto {
  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  outletIds?: string[];
}

export class MenuVersionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  versionNumber!: number;

  @ApiPropertyOptional({ nullable: true })
  label!: string | null;

  @ApiPropertyOptional({ nullable: true })
  changeSummary!: string | null;

  @ApiProperty({ enum: MenuVersionStatus })
  status!: MenuVersionStatus;

  @ApiPropertyOptional({ nullable: true })
  publishedAt!: Date | null;

  @ApiProperty()
  snapshotSummary!: {
    categoriesCount: number;
    itemsCount: number;
    variantsCount: number;
    modifierGroupsCount: number;
    combosCount: number;
    channelsCount: number;
  };

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class MenuPublishPreviewResponseDto {
  @ApiProperty()
  businessId!: string;

  @ApiPropertyOptional({ nullable: true })
  versionId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  versionNumber!: number | null;

  @ApiProperty({ enum: MenuPublishMergePolicy })
  mergePolicy!: MenuPublishMergePolicy;

  @ApiProperty()
  catalogCounts!: {
    categoriesCount: number;
    itemsCount: number;
  };

  @ApiProperty({ type: [Object] })
  outlets!: Array<{
    outletId: string;
    outletName: string;
    outletCode: string;
    outletStatus: string;
    customizedItemsCount: number;
    willApplyCount: number;
    willPreserveOverridesCount: number;
    willOverwriteOverridesCount: number;
    eligibleForPublish: boolean;
    warning: string | null;
  }>;
}

export class MenuPublishJobResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty()
  versionId!: string;

  @ApiProperty()
  versionNumber!: number;

  @ApiProperty()
  mergePolicy!: string;

  @ApiProperty({ enum: MenuPublishStatus })
  status!: MenuPublishStatus;

  @ApiProperty()
  totalOutlets!: number;

  @ApiProperty()
  successCount!: number;

  @ApiProperty()
  failedCount!: number;

  @ApiProperty({ type: [Object] })
  outletResults!: Array<{
    outletId: string;
    outletName: string;
    status: MenuPublishOutletStatus;
    appliedCount: number;
    skippedOverrideCount: number;
    errorMessage: string | null;
    attemptedAt: Date;
  }>;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
