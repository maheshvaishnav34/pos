import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { RoleScope } from '../../../generated/prisma/enums.js';

export class CreateRoleDto {
  @ApiProperty({ example: 'FLOOR_SUPERVISOR' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,63}$/, {
    message: 'Role code must be uppercase alphanumeric/underscore (2-64 chars)',
  })
  code!: string;

  @ApiProperty({ example: 'Floor Supervisor' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Supervises dining floor and table operations' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: RoleScope, default: RoleScope.OUTLET })
  @IsOptional()
  @IsEnum(RoleScope)
  scope?: RoleScope;

  @ApiPropertyOptional({
    example: 50,
    description: 'Privilege hierarchy level (lower means higher authority)',
    minimum: 2,
    maximum: 1000,
  })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(1000)
  hierarchyLevel?: number;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  permissionIds?: string[];
}
