import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class PlantDescriptionDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(40)
  @MaxLength(1000)
  description: string;
}
