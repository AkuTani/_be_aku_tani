import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  LightNeed,
  RainTolerance,
  Source,
  WaterNeed,
} from '../../generated/prisma/enums.js';

export class CreatePlantDto {
  @IsString()
  @IsNotEmpty()
  canonical_name: string;

  @IsString()
  @IsOptional()
  scientific_name?: string;

  @IsString({ each: true })
  @IsOptional()
  aliases?: string[];

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsNumber()
  temp_min_c?: number;

  @IsOptional()
  @IsNumber()
  temp_max_c?: number;

  @IsOptional()
  @IsNumber()
  humidity_min_pct?: number;

  @IsOptional()
  @IsNumber()
  humidity_max_pct?: number;

  @IsOptional()
  @IsNumber()
  wind_max_kmh?: number;

  @IsOptional()
  @IsEnum(RainTolerance)
  rain_tolerance?: RainTolerance;

  @IsOptional()
  @IsEnum(WaterNeed)
  water_need?: WaterNeed;

  @IsOptional()
  @IsEnum(LightNeed)
  light_need?: LightNeed;

  @IsOptional()
  @IsString()
  suitable_months?: string;

  @IsString()
  @IsOptional()
  soil_notes?: string;

  @IsString()
  @IsOptional()
  photo_url?: string;

  @IsEnum(Source)
  @IsNotEmpty()
  source: Source;

  @IsString()
  @IsOptional()
  model_id?: string;

  @IsString()
  @IsOptional()
  prompt_version?: string;

  @IsOptional()
  @IsObject()
  source_refs?: Record<string, unknown>;
}
