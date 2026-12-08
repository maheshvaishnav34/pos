import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { parseOptionalBooleanQuery } from '../../../common/utils/query.util.js';
import { TableStatus } from '../../../generated/prisma/enums.js';

export class UpdateTableStatusDto {
  @ApiProperty({ enum: TableStatus, example: TableStatus.AVAILABLE })
  @IsEnum(TableStatus)
  status!: TableStatus;
}

export class ListTablesQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @ApiPropertyOptional({ enum: TableStatus })
  @IsOptional()
  @IsEnum(TableStatus)
  status?: TableStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Search by tableNumber or displayName' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}
