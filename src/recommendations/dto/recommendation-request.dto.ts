import { IsString, Length, Matches } from 'class-validator';

export class RecommendationRequestDto {
  @IsString()
  @Length(2, 60, { message: 'Nama tanaman harus 2-60 karakter.' })
  @Matches(/^[\p{L}\p{N}\s'.,-]+$/u, {
    message: 'Nama tanaman hanya boleh berisi huruf, angka, spasi, dan tanda baca umum.',
  })
  cropName: string;
}
