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

  @IsNumber()
  @IsNotEmpty()
  temp_min_c: number;

  @IsNumber()
  @IsNotEmpty()
  temp_max_c: number;

  @IsNumber()
  @IsNotEmpty()
  humidity_min_pct: number;

  @IsNumber()
  @IsNotEmpty()
  humidity_max_pct: number;

  @IsNumber()
  @IsNotEmpty()
  wind_max_kmh: number;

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
}
