import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  PEST_ADVICE_RISK_LEVELS,
  type PestAdviceRiskLevel,
} from '../pest-advice.types.js';

export class PestAdviceSourceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  url: string;
}

export class PestAdviceRecommendationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  class_key: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  organic_solution: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  chemical_solution: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  prevention: string;

  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PestAdviceSourceDto)
  sources: PestAdviceSourceDto[];
}

export class PestAdviceOutputDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1200)
  summary: string;

  @IsIn([...PEST_ADVICE_RISK_LEVELS])
  risk_level: PestAdviceRiskLevel;

  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => PestAdviceRecommendationDto)
  recommendations: PestAdviceRecommendationDto[];

  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  warnings: string[];
}
