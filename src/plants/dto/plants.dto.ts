import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  LightNeed,
  RainTolerance,
  WaterNeed,
} from '../../generated/prisma/enums.js';

export class CreatePlantDto {
  @IsString()
  @IsNotEmpty()
  canonicalName: string;

  @IsString()
  @IsOptional()
  scientificName?: string;

  @IsString({ each: true })
  @IsOptional()
  aliases?: string[];

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsNumber()
  @IsNotEmpty()
  tempMinC: number;

  @IsNumber()
  @IsNotEmpty()
  tempMaxC: number;

  @IsNumber()
  @IsNotEmpty()
  humidityMinPct: number;

  @IsNumber()
  @IsNotEmpty()
  humidityMaxPct: number;

  @IsNumber()
  @IsNotEmpty()
  windMaxKmh: number;

  @IsEnum(RainTolerance)
  @IsNotEmpty()
  rain_tolerance: RainTolerance;

  @IsEnum(WaterNeed)
  @IsNotEmpty()
  water_need: WaterNeed;

  @IsEnum(LightNeed)
  @IsNotEmpty()
  light_need: LightNeed;

  @IsString()
  @IsNotEmpty()
  suitable_months: string;

  @IsString()
  @IsOptional()
  soil_notes?: string;

  @IsString()
  @IsNotEmpty()
  source: string;

  @IsString()
  @IsOptional()
  modelId?: string;

  @IsString()
  @IsOptional()
  promptVersion?: string;
}
