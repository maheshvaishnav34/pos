import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, ValidateNested } from 'class-validator';
import { RoleAssignmentDto } from './role-assignment.dto.js';

export class AssignUserRolesDto {
  @ApiProperty({ type: [RoleAssignmentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleAssignmentDto)
  roleAssignments!: RoleAssignmentDto[];
}
