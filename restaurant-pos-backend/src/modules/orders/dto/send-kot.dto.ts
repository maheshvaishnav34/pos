import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { trimUppercase } from '../../../common/utils/query.util.js';

export class SendKotDto {
  @ApiPropertyOptional({
    type: [String],
    example: ['99999999-9999-4999-8999-999999999999'],
    description: 'Specific PENDING orderItemIds to include; defaults to all pending items',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  itemIds?: string[];

  @ApiPropertyOptional({ example: 'TANDOOR' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  stationCode?: string;
}
