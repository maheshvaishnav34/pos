import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { trimString } from '../../../common/utils/query.util.js';
import { TableStatus } from '../../../generated/prisma/enums.js';

export class CancelOrderDto {
  @ApiProperty({ example: 'Guest changed mind before food preparation' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  cancelReason!: string;

  @ApiPropertyOptional({
    enum: [TableStatus.AVAILABLE, TableStatus.CLEANING],
    example: TableStatus.AVAILABLE,
  })
  @IsOptional()
  @IsIn([TableStatus.AVAILABLE, TableStatus.CLEANING])
  nextTableStatus?: typeof TableStatus.AVAILABLE | typeof TableStatus.CLEANING;
}

export class VoidOrderDto {
  @ApiProperty({ example: 'Duplicate order entry spotted during shift audit' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  reason!: string;

  @ApiPropertyOptional({
    enum: [TableStatus.AVAILABLE, TableStatus.CLEANING],
    example: TableStatus.CLEANING,
  })
  @IsOptional()
  @IsIn([TableStatus.AVAILABLE, TableStatus.CLEANING])
  nextTableStatus?: typeof TableStatus.AVAILABLE | typeof TableStatus.CLEANING;
}

export class CompleteOrderDto {
  @ApiPropertyOptional({
    enum: [TableStatus.AVAILABLE, TableStatus.CLEANING],
    example: TableStatus.CLEANING,
  })
  @IsOptional()
  @IsIn([TableStatus.AVAILABLE, TableStatus.CLEANING])
  nextTableStatus?: typeof TableStatus.AVAILABLE | typeof TableStatus.CLEANING;
}
