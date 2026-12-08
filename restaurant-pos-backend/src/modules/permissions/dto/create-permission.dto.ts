import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class CreatePermissionDto {
  @ApiProperty({
    example: 'reports.export',
    description: 'Unique permission code in <module>.<action> snake_case format',
  })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/, {
    message: 'Permission code must follow <module>.<action> lowercase snake_case format',
  })
  @MaxLength(100)
  code!: string;

  @ApiProperty({ example: 'Export Reports' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'reports' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]*$/, {
    message: 'Module must be lowercase alphanumeric/underscore',
  })
  @MaxLength(64)
  module!: string;

  @ApiPropertyOptional({ example: 'Export financial and POS reports to CSV/PDF' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(500)
  description?: string;
}
