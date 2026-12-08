import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { parseOptionalBooleanQuery } from '../../../../common/utils/query.util.js';

export class ExportMenuQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ type: Boolean, default: true })
  @IsOptional()
  @Transform(parseOptionalBooleanQuery)
  @IsBoolean()
  includeVariants?: boolean;
}
