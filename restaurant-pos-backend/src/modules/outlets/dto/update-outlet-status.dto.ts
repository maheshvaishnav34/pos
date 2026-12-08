import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { OutletStatus } from '../../../generated/prisma/enums.js';

export class UpdateOutletStatusDto {
  @ApiProperty({ enum: OutletStatus, example: OutletStatus.ACTIVE })
  @IsEnum(OutletStatus)
  status!: OutletStatus;
}
