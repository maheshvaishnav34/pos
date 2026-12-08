import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class AssignBusinessUserDto {
  @ApiPropertyOptional({
    default: false,
    description: 'Grant business owner privileges to the assigned user',
  })
  @IsOptional()
  @IsBoolean()
  isOwner?: boolean;
}
