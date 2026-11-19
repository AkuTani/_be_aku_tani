import { IsNotEmpty, IsString, MinLength, ValidateIf } from 'class-validator';

export class UserLoginDto {
  @ValidateIf((dto: UserLoginDto) => !dto.username)
  @IsString()
  @IsNotEmpty()
  email?: string;

  @ValidateIf((dto: UserLoginDto) => !dto.email)
  @IsString()
  @IsNotEmpty()
  username?: string;

  @IsString()
  @MinLength(1)
  password: string;
}
