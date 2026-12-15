import {
  PEST_ADVICE_PROMPT_VERSION,
  PEST_ADVICE_SCHEMA,
  PEST_ADVICE_SYSTEM,
  pestAdviceInput,
} from './pest-advice.prompt.js';
import type { PestAdviceInput } from './pest-advice.types.js';

const input: PestAdviceInput = {
  detections: [{ class_key: 'Caterpillars', confidence: 0.9123, count: 2 }],
  catalog: [
    {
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
    },
  ],
};

describe('pest advice prompt', () => {
  it('uses Indonesian system prompt and forbids invented doses', () => {
    expect(PEST_ADVICE_PROMPT_VERSION).toBe('pest-advice-v1');
    expect(PEST_ADVICE_SYSTEM).toContain('Bahasa Indonesia');
    expect(PEST_ADVICE_SYSTEM).toContain('dosis');
    expect(PEST_ADVICE_SYSTEM).toContain('KATALOG');
    expect(PEST_ADVICE_SYSTEM).toContain('JSON');
  });

  it('includes catalog and detections in the input', () => {
    const text = pestAdviceInput(input);
    expect(text).toContain('Caterpillars');
    expect(text).toContain('Gunakan insektisida terdaftar');
    expect(text).toContain('confidence 91%');
  });

  it('requires structured JSON output', () => {
    expect(PEST_ADVICE_SCHEMA.required).toEqual([
      'summary',
      'risk_level',
      'recommendations',
      'warnings',
    ]);
    expect(
      PEST_ADVICE_SCHEMA.properties.recommendations.items.required,
    ).toContain('chemical_solution');
  });
});
