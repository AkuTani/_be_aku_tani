import { buildDeterministicPestAdvice } from './pest-advice.fallback.js';
import type { PestCatalogSnapshot } from './pest-advice.types.js';

const pestCatalog: PestCatalogSnapshot = {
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

const nonPestCatalog: PestCatalogSnapshot = {
  ...pestCatalog,
  class_key: 'Bees',
  name_id: 'Lebah',
  is_pest: false,
  chemical_solution: 'Tidak dianjurkan.',
};

describe('buildDeterministicPestAdvice', () => {
  it('copies catalog solutions verbatim', () => {
    const result = buildDeterministicPestAdvice({
      detections: [{ class_key: 'Caterpillars', confidence: 0.4, count: 1 }],
      catalogByKey: new Map([['caterpillars', pestCatalog]]),
      fallbackReason: 'below_threshold',
    });

    expect(result.source).toBe('fallback');
    expect(result.fallback_reason).toBe('below_threshold');
    expect(result.risk_level).toBe('rendah');
    expect(result.recommendations[0].chemical_solution).toBe(
      pestCatalog.chemical_solution,
    );
  });

  it('marks non-pest detections as not a pest', () => {
    const result = buildDeterministicPestAdvice({
      detections: [{ class_key: 'Bees', confidence: 0.95, count: 1 }],
      catalogByKey: new Map([['bees', nonPestCatalog]]),
      fallbackReason: 'no_pest',
    });

    expect(result.risk_level).toBe('tidak_ada_hama');
    expect(result.warnings.join(' ')).toContain('bukan hama');
  });
});
