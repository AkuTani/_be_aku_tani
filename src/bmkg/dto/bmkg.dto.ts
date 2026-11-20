import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GetWeatherDto {
  @ApiProperty({ example: '31.75.09.1001' })
  @IsString()
  @IsNotEmpty()
  adm4: string;
}
