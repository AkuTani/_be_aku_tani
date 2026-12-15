import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { Pest } from '../../generated/prisma/client.js';
import type { PestCatalogService } from '../pest-catalog.service.js';
import type { PestConfig } from '../pest.config.js';
import type {
  GeneratedPestAdvice,
  PestAdviceGenerator,
} from './pest-advice.generator.js';
import { PestAdviceService } from './pest-advice.service.js';
import type { PestAdviceResult } from './pest-advice.types.js';

const pestRow = {
  id: 1,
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
  verified: true,
  verified_by_id: null,
  created_at: new Date(),
  updated_at: new Date(),
} as Pest;

function setup(
  options: {
    cached?: PestAdviceResult | null;
    rows?: Pest[];
    generate?: ReturnType<typeof vi.fn>;
  } = {},
) {
  const findUnique = vi
    .fn()
    .mockResolvedValue(options.cached ? { advice: options.cached } : null);
  const upsert = vi.fn().mockResolvedValue({});
  const prisma = {
    pestAdvice: { findUnique, upsert },
  } as unknown as PrismaService;

  const rows = options.rows ?? [pestRow];
  const catalog = {
    findByClassKeys: vi
      .fn()
      .mockResolvedValue(
        new Map(rows.map((row) => [row.class_key.toLowerCase(), row])),
      ),
  } as unknown as PestCatalogService;

  const config = {
    adviceConfidenceThreshold: 0.6,
  } as PestConfig;

  const generate = options.generate ?? vi.fn();
  const generator = { generate } as unknown as PestAdviceGenerator;

  const service = new PestAdviceService(prisma, catalog, config, generator);
  return { service, findUnique, upsert, generate };
}

function llmGenerated(): GeneratedPestAdvice {
  return {
    provider: 'gemini',
    modelId: 'gemini-test',
    promptVersion: 'pest-advice-v1',
    output: {
      summary: 'Terdeteksi ulat pada tanaman.',
      risk_level: 'sedang',
      recommendations: [
        {
          class_key: 'Caterpillars',
          name_id: pestRow.name_id,
          reason: 'Ulat terlihat dari gejala daun berlubang.',
          organic_solution: pestRow.organic_solution,
          chemical_solution: pestRow.chemical_solution,
          prevention: pestRow.prevention,
          sources: pestRow.sources as Array<{ title: string; url: string }>,
        },
      ],
      warnings: ['Baca label sebelum aplikasi.'],
    },
  };
}

const params = {
  imageHash: 'a'.repeat(64),
  modelVersion: '1.0.0',
};

describe('PestAdviceService', () => {
  it('returns cached advice without calling LLM', async () => {
    const cached: PestAdviceResult = {
      source: 'llm',
      provider: 'gemini',
      model_id: 'gemini-test',
      prompt_version: 'pest-advice-v1',
      fallback_reason: null,
      risk_level: 'sedang',
      summary: 'Tersimpan.',
      recommendations: [],
      warnings: [],
      generated_at: new Date().toISOString(),
      cached: false,
    };
    const { service, generate } = setup({ cached });

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Caterpillars', confidence: 0.9 }],
    });

    expect(result.cached).toBe(true);
    expect(generate).not.toHaveBeenCalled();
  });

  it('skips LLM below confidence threshold', async () => {
    const { service, generate, upsert } = setup();

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Caterpillars', confidence: 0.4 }],
    });

    expect(result.source).toBe('fallback');
    expect(result.fallback_reason).toBe('below_threshold');
    expect(generate).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('calls LLM and caches result when confidence passes threshold', async () => {
    const generate = vi.fn().mockResolvedValue(llmGenerated());
    const { service, upsert } = setup({ generate });

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Caterpillars', confidence: 0.91 }],
    });

    expect(result.source).toBe('llm');
    expect(result.provider).toBe('gemini');
    expect(result.cached).toBe(false);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          image_hash_model_version: {
            image_hash: params.imageHash,
            model_version: params.modelVersion,
          },
        },
      }),
    );
  });

  it('falls back when LLM throws', async () => {
    const generate = vi.fn().mockRejectedValue(new Error('network'));
    const { service } = setup({ generate });

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Caterpillars', confidence: 0.9 }],
    });

    expect(result.source).toBe('fallback');
    expect(result.fallback_reason).toBe('llm_error');
  });

  it('falls back when LLM output is ungrounded', async () => {
    const generated = llmGenerated();
    generated.output.recommendations[0].chemical_solution = 'Semprot 5 ml/L.';
    const generate = vi.fn().mockResolvedValue(generated);
    const { service, upsert } = setup({ generate });

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Caterpillars', confidence: 0.9 }],
    });

    expect(result.source).toBe('fallback');
    expect(result.fallback_reason).toBe('invalid_output');
    expect(upsert).not.toHaveBeenCalled();
  });

  it('does not call LLM for non-pest classes', async () => {
    const beeRow = {
      ...pestRow,
      id: 2,
      class_key: 'Bees',
      name_id: 'Lebah',
      is_pest: false,
    } as Pest;
    const generate = vi.fn();
    const { service } = setup({ rows: [beeRow], generate });

    const result = await service.adviseForScan({
      ...params,
      detections: [{ class_key: 'Bees', confidence: 0.95 }],
    });

    expect(result.source).toBe('fallback');
    expect(result.fallback_reason).toBe('no_pest');
    expect(generate).not.toHaveBeenCalled();
  });
});
