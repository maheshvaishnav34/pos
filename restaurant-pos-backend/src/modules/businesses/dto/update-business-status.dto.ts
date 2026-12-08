import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { BusinessStatus } from '../../../generated/prisma/enums.js';

export class UpdateBusinessStatusDto {
  @ApiProperty({ enum: BusinessStatus, example: BusinessStatus.ACTIVE })
  @IsEnum(BusinessStatus)
  status!: BusinessStatus;
}
