import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';
import { trimUppercase } from '../../../common/utils/query.util.js';
import type { KitchenStation } from '../../../generated/prisma/client.js';
import { KotResponseDto } from '../../orders/dto/order-response.dto.js';

export class KitchenStationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  outletId!: string;

  @ApiProperty({ example: 'Tandoor & Grill' })
  name!: string;

  @ApiProperty({ example: 'TANDOOR' })
  code!: string;

  @ApiProperty({ type: [String] })
  itemCategories!: string[];

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class KdsBootstrapQueryDto {
  @ApiPropertyOptional({ example: 'TANDOOR' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,64}$/)
  stationCode?: string;
}

export class KdsBootstrapResponseDto {
  @ApiProperty()
  outletId!: string;

  @ApiPropertyOptional({ nullable: true })
  stationCode!: string | null;

  @ApiPropertyOptional({ type: KitchenStationResponseDto, nullable: true })
  station!: KitchenStationResponseDto | null;

  @ApiProperty({ type: [KotResponseDto] })
  activeKots!: KotResponseDto[];

  @ApiProperty()
  totalActiveCount!: number;

  @ApiProperty()
  bootstrappedAt!: Date;
}

export function toKitchenStationResponse(station: KitchenStation): KitchenStationResponseDto {
  return {
    id: station.id,
    outletId: station.outletId,
    name: station.name,
    code: station.code,
    itemCategories: station.itemCategories,
    isActive: station.isActive,
    sortOrder: station.sortOrder,
    createdAt: station.createdAt,
    updatedAt: station.updatedAt,
  };
}
