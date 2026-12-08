import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional } from 'class-validator';
import {
  IsNonNegativeMoney,
  normalizeMoneyTransform,
} from '../../menu/pricing/decimal-money.util.js';

export class OpenShiftDto {
  @ApiProperty({ example: '2000.00', description: 'Opening cash float balance' })
  @Transform(normalizeMoneyTransform)
  @IsNonNegativeMoney()
  openingBalance!: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { '500': 2, '200': 5 },
  })
  @IsOptional()
  @IsObject()
  denominations?: Record<string, unknown>;
}
