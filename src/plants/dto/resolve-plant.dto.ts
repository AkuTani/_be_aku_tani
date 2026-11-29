import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ResolvePlantDto {
  @ApiProperty({ example: 'padi' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'padi sawah' })
  @IsArray()
  @IsOptional()
  aliases: string[];
}
