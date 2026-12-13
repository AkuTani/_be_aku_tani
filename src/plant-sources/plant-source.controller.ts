import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PlantSourceService } from './plant-source.service.js';

class ResolvePlantSourceDto {
  @ApiProperty({ example: 'padi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: 'true',
    description: 'Aktifkan pencarian suitable_months lewat Claude web search',
  })
  @IsOptional()
  @IsString()
  @IsIn(['true', 'false'])
  include_ai?: string;
}

@ApiTags('plant-sources')
@Controller('api/plant-sources')
export class PlantSourceController {
  constructor(private readonly sources: PlantSourceService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Ambil data tanaman dari GBIF, FAO ECOCROP, dan Claude opsional',
  })
  resolve(@Query() dto: ResolvePlantSourceDto) {
    return this.sources.resolve(dto.name, [], {
      includeAiMonths: dto.include_ai === 'true',
    });
  }
}
