import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';

export class UserRegisterDto {
  @ApiProperty({ example: 'AndreanGwen', minLength: 3, maxLength: 20 })
  @IsString()
  @Length(3, 20)
  username: string;

  @ApiProperty({ example: 'andrean.gwen@binus.ac.id' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Admin123!', minLength: 8 })
  @IsString()
  @Length(8)
  password: string;

  @ApiProperty({ example: '31' })
  @IsString()
  province_id: string;

  @ApiProperty({ example: '31.75' })
  @IsString()
  regency_id: string;

  @ApiProperty({ example: '31.75.09' })
  @IsString()
  district_id: string;

  @ApiProperty({ example: '31.75.09.1001' })
  @IsString()
  village_id: string;

  @ApiProperty({ example: '31.75.09.1001' })
  @IsString()
  adm4: string;

  @ApiPropertyOptional({ example: 'Jl. Makmur No. 38' })
  @IsString()
  @IsOptional()
  address: string;
}
