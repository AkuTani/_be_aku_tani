import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class GetWeatherDto {
  @ApiProperty({ example: '31.75.09.1001' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/, {
    message: 'adm4 must be in format 31.75.09.1001',
  })
  adm4: string;
}
