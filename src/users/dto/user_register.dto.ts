import { IsEmail, IsOptional, IsString, Length } from 'class-validator';

export class UserRegisterDto {
  @IsString()
  @Length(3, 20)
  username: string;

  @IsEmail()
  email: string;

  @IsString()
  @Length(8)
  password: string;

  @IsString()
  province_id: string;

  @IsString()
  regency_id: string;

  @IsString()
  district_id: string;

  @IsString()
  village_id: string;

  @IsString()
  adm4: string;

  @IsString()
  @IsOptional()
  address: string;
}
