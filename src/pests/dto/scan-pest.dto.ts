import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class ScanPestDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'ID tanaman (opsional) untuk dikaitkan dengan hasil scan',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    return Number(value);
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  plant_id?: number;
}
