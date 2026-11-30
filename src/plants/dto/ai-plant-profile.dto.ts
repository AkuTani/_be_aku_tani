import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import {
  LightNeed,
  RainTolerance,
  WaterNeed,
} from '../../generated/prisma/enums.js';

@ValidatorConstraint({ name: 'plantRanges', async: false })
class PlantRangesConstraint implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const dto = args.object as AiPlantProfileDto;
    const temperatureOk =
      dto.temp_min_c == null ||
      dto.temp_max_c == null ||
      dto.temp_min_c < dto.temp_max_c;
    const humidityOk =
      dto.humidity_min_pct == null ||
      dto.humidity_max_pct == null ||
      dto.humidity_min_pct <= dto.humidity_max_pct;
    return temperatureOk && humidityOk;
  }

  defaultMessage(): string {
    return 'Rentang suhu atau kelembapan tidak valid';
  }
}

const emptyToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }
  return value.trim();
};

export class AiPlantProfileDto {
  @Transform(emptyToUndefined)
  @IsString()
  @IsOptional()
  @MaxLength(255)
  scientific_name?: string;

  @IsArray()
  @IsString({ each: true })
  aliases: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;

  @IsOptional()
  @IsNumber()
  temp_min_c?: number;

  @IsOptional()
  @IsNumber()
  @Validate(PlantRangesConstraint)
  temp_max_c?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  humidity_min_pct?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  humidity_max_pct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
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

  @Transform(({ value }) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return undefined;
    }
    return value
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .join(',');
  })
  @IsOptional()
  @IsString()
  @Matches(/^(?:[1-9]|1[0-2])(?:,(?:[1-9]|1[0-2]))*$/)
  suitable_months?: string;

  @Transform(emptyToUndefined)
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  soil_notes?: string;
}

// Digunakan untuk validasi agar AI menjawab sesuai dengan format yang diharapkan
export const AI_PLANT_PROFILE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    scientific_name: { type: 'string' },
    aliases: { type: 'array', items: { type: 'string' } },
    description: { type: 'string' },
    temp_min_c: { type: 'number' },
    temp_max_c: { type: 'number' },
    humidity_min_pct: { type: 'integer' },
    humidity_max_pct: { type: 'integer' },
    wind_max_kmh: { type: 'number' },
    rain_tolerance: {
      type: 'string',
      enum: ['NONE', 'LIGHT', 'MODERATE', 'HEAVY'],
    },
    water_need: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
    light_need: {
      type: 'string',
      enum: ['FULL_SUN', 'PARTIAL_SHADE', 'SHADE'],
    },
    suitable_months: { type: 'string' },
    soil_notes: { type: 'string' },
  },
  required: ['aliases', 'description'],
} as const;
