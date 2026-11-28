import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ResolvePlantDto {
  @ApiProperty({ example: 'padi' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'padi sawah' })
  @IsString()
  @IsOptional()
  aliases: string[];
}
