import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleScope } from '../../../generated/prisma/enums.js';
import { PermissionResponseDto } from '../../permissions/dto/permission-response.dto.js';

export class RoleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'MANAGER' })
  code!: string;

  @ApiProperty({ example: 'Outlet Manager' })
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty({ enum: RoleScope })
  scope!: RoleScope;

  @ApiProperty({ example: 30 })
  hierarchyLevel!: number;

  @ApiProperty({ example: true })
  isSystem!: boolean;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ type: [PermissionResponseDto] })
  permissions!: PermissionResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
