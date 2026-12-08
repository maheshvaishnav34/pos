import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsDateString, IsOptional, IsUUID } from 'class-validator';

function parseOutletIds(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null || raw === '') {
    return undefined;
  }
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const cleaned = items
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : undefined;
}

export class ConsolidatedDateRangeQueryDto {
  @ApiProperty({ example: '2026-11-01' })
  @IsDateString()
  from!: string;

  @ApiProperty({ example: '2026-11-30' })
  @IsDateString()
  to!: string;

  @ApiPropertyOptional({
    description: 'Comma-separated or repeated outlet UUIDs belonging to the business',
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => parseOutletIds(value))
  @IsArray()
  @IsUUID('4', { each: true })
  outletIds?: string[];
}

export class ConsolidatedInventoryQueryDto {
  @ApiPropertyOptional({
    description: 'Comma-separated or repeated outlet UUIDs belonging to the business',
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => parseOutletIds(value))
  @IsArray()
  @IsUUID('4', { each: true })
  outletIds?: string[];
}
