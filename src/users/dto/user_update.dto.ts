import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({
    example: 'Ahn Jeong Won',
    minLength: 3,
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @Length(3, 20)
  username?: string;

  @ApiPropertyOptional({ example: 'ahn.jeong@binus.ac.id' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '31' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  province_id?: string;

  @ApiPropertyOptional({ example: '31.72' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  regency_id?: string;

  @ApiPropertyOptional({ example: '31.72.02' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  district_id?: string;

  @ApiPropertyOptional({ example: '31.72.02.1003' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  village_id?: string;

  @ApiPropertyOptional({ example: '31.72.02.1003' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/, {
    message: 'adm4 harus berformat 31.72.02.1003',
  })
  adm4?: string;

  @ApiPropertyOptional({ example: 'Jl. Makmur No. 38' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;
}
