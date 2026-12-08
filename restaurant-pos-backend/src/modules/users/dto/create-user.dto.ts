import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RoleAssignmentDto } from './role-assignment.dto.js';

export class CreateUserDto {
  @ApiProperty({ example: 'Aarav Sharma' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'aarav.sharma@example.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: 'aarav.sharma' })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,64}$/, {
    message:
      'Username must be 3-64 characters using letters, numbers, dots, underscores, or hyphens',
  })
  username!: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiProperty({
    example: 'StrongPass@123',
    description: 'Minimum 8 characters including uppercase, lowercase, and numeric digit',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must contain at least one uppercase letter, one lowercase letter, and one digit',
  })
  password!: string;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  businessIds?: string[];

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  outletIds?: string[];

  @ApiPropertyOptional({ type: [RoleAssignmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleAssignmentDto)
  roleAssignments?: RoleAssignmentDto[];
}
