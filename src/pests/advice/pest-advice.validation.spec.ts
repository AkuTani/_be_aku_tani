import { BadRequestException } from '@nestjs/common';
import type { PestAdviceOutputDto } from './dto/pest-advice-output.dto.js';
import type {
  PestCatalogSnapshot,
  PestDetectionSummary,
} from './pest-advice.types.js';
import { assertPestAdviceGrounded } from './pest-advice.validation.js';

const catalog: PestCatalogSnapshot = {
  class_key: 'Caterpillars',
  name_id: 'Ulat',
  scientific_name: null,
  category: 'Serangga',
  is_pest: true,
  symptoms: 'Daun berlubang.',
  affected_plants: 'Kubis.',
  organic_solution: 'Ambil ulat secara manual.',
  chemical_solution:
    'Gunakan insektisida terdaftar untuk Lepidoptera sesuai label.',
  prevention: 'Rotasi tanaman.',
  sources: [
    {
      title: 'UMN Extension',
      url: 'https://extension.umn.edu/yard-and-garden-insects',
    },
  ],
};

const catalogByKey = new Map([['caterpillars', catalog]]);
const detections: PestDetectionSummary[] = [
  { class_key: 'Caterpillars', confidence: 0.9, count: 1 },
];

function validOutput(): PestAdviceOutputDto {
  return {
    summary: 'Terdeteksi ulat pada tanaman.',
    risk_level: 'sedang',
    recommendations: [
      {
        class_key: 'Caterpillars',
        name_id: catalog.name_id,
        reason: 'Ulat terlihat dari gejala daun berlubang.',
        organic_solution: catalog.organic_solution,
        chemical_solution: catalog.chemical_solution,
        prevention: catalog.prevention,
        sources: catalog.sources.map((source) => ({ ...source })),
      },
    ],
    warnings: ['Baca label sebelum aplikasi.'],
  };
}

describe('assertPestAdviceGrounded', () => {
  it('accepts exact catalog copy', () => {
    expect(() =>
      assertPestAdviceGrounded(validOutput(), catalogByKey, detections),
    ).not.toThrow();
  });

  it('rejects invented chemical dose', () => {
    const output = validOutput();
    output.recommendations[0].chemical_solution =
      'Semprot 2 ml/L setiap 3 hari.';
    expect(() =>
      assertPestAdviceGrounded(output, catalogByKey, detections),
    ).toThrow(BadRequestException);
  });

  it('rejects invented numeric dose in summary', () => {
    const output = validOutput();
    output.summary = 'Semprotkan 2 ml/L larutan.';
    expect(() =>
      assertPestAdviceGrounded(output, catalogByKey, detections),
    ).toThrow(BadRequestException);
  });

  it('rejects unknown class key and missing catalog class', () => {
    const unknown = validOutput();
    unknown.recommendations[0].class_key = 'Aphids';
    expect(() =>
      assertPestAdviceGrounded(unknown, catalogByKey, detections),
    ).toThrow(BadRequestException);

    const missing = validOutput();
    missing.recommendations = [];
    expect(() =>
      assertPestAdviceGrounded(missing, catalogByKey, detections),
    ).toThrow(BadRequestException);
  });
});
