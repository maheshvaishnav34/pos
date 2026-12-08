import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsUUID } from 'class-validator';

export enum PermissionAssignmentMode {
  REPLACE = 'replace',
  ADD = 'add',
  REMOVE = 'remove',
}

export class AssignRolePermissionsDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @IsUUID('4', { each: true })
  permissionIds!: string[];

  @ApiPropertyOptional({
    enum: PermissionAssignmentMode,
    default: PermissionAssignmentMode.REPLACE,
  })
  @IsOptional()
  @IsEnum(PermissionAssignmentMode)
  mode?: PermissionAssignmentMode;
}
