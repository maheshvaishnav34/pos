import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { trimString, trimUppercase } from '../../../../common/utils/query.util.js';
import { MenuChannelType } from '../../../../generated/prisma/enums.js';
import { IsNonNegativeMoney, normalizeMoneyTransform } from '../../pricing/decimal-money.util.js';

export class CreateMenuChannelDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;

  @ApiProperty({ enum: MenuChannelType, example: MenuChannelType.DINE_IN })
  @IsEnum(MenuChannelType)
  channelType!: MenuChannelType;

  @ApiProperty({ example: 'Dine-In' })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'DINE_IN' })
  @Transform(trimUppercase)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,63}$/)
  code!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: Object, nullable: true })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown> | null;
}

export class UpdateMenuChannelDto {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: Object, nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsObject()
  config?: Record<string, unknown> | null;
}

export class ChannelMenuItemConfigDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  menuItemId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: '310.00', nullable: true })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  price?: string | null;
}

export class UpsertChannelItemsDto {
  @ApiProperty({ type: [ChannelMenuItemConfigDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ChannelMenuItemConfigDto)
  items!: ChannelMenuItemConfigDto[];
}

export class ListMenuChannelsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  businessId?: string;
}

export class MenuChannelResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ enum: MenuChannelType })
  channelType!: MenuChannelType;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ type: Object, nullable: true })
  config!: Record<string, unknown> | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class MenuChannelItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  channelId!: string;

  @ApiProperty({ format: 'uuid' })
  menuItemId!: string;

  @ApiProperty()
  isEnabled!: boolean;

  @ApiProperty()
  isAvailable!: boolean;

  @ApiPropertyOptional({ nullable: true, example: '310.00' })
  price!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
