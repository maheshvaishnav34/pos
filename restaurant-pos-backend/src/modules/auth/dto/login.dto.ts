import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'owner@restaurant.com',
    description: 'User email address or username',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  identifier!: string;

  @ApiProperty({ example: 'StrongPass@123' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
