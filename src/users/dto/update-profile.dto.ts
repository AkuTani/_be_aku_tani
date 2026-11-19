import { IsEnum, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import { SoilType } from '../../generated/prisma/enums.js';

export class UpdateProfileDto {
  /**
   * BMKG region code, 4 levels: province.district.subdistrict.village.
   * Example: "31.71.01.1001" (Gambir, Jakarta Pusat).
   */
  @Matches(/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/, {
    message:
      'Kode wilayah BMKG (adm4) harus berformat seperti 31.71.01.1001.',
  })
  adm4: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(14)
  soilPh?: number;

  @IsOptional()
  @IsEnum(SoilType)
  soilType?: SoilType;
}
