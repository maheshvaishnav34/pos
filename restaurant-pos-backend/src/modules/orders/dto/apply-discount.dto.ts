import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { trimString, trimUppercase } from '../../../common/utils/query.util.js';
import { DiscountType } from '../../../generated/prisma/enums.js';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class ApplyDiscountDto {
  @ApiProperty({ enum: DiscountType, example: DiscountType.PERCENTAGE })
  @IsEnum(DiscountType)
  discountType!: DiscountType;

  @ApiProperty({
    example: '10.00',
    description: 'Percentage (for PERCENTAGE type) or monetary amount (for fixed types)',
  })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  value!: string;

  @ApiProperty({ example: 'Happy Hour 10% Off' })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label!: string;

  @ApiPropertyOptional({ example: 'HAPPY10' })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional({
    example: '77777777-7777-4777-8777-777777777777',
    description: 'Optional orderItemId for item-level discount',
  })
  @IsOptional()
  @IsUUID()
  targetItemId?: string;

  @ApiPropertyOptional({
    example: '88888888-8888-4888-8888-888888888888',
    description: 'Manager user ID approving discount above role limit',
  })
  @IsOptional()
  @IsUUID()
  approvedById?: string;

  @ApiPropertyOptional({ example: 'Regular VIP guest approved by outlet manager' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  approvalReason?: string;
}
