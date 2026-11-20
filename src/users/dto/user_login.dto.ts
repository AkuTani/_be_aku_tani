import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength, ValidateIf } from 'class-validator';

export class UserLoginDto {
  @ApiPropertyOptional({ example: 'andrean.gwen@binus.ac.id' })
  @ValidateIf((dto: UserLoginDto) => !dto.username)
  @IsString()
  @IsNotEmpty()
  email?: string;

  @ApiPropertyOptional({ example: 'AndreanGwen' })
  @ValidateIf((dto: UserLoginDto) => !dto.email)
  @IsString()
  @IsNotEmpty()
  username?: string;

  @ApiProperty({ example: 'Admin123!', minLength: 8 })
  @IsString()
  @MinLength(1)
  password: string;
}
