import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyWeather } from '../../weather/weather.types.js';
import {
  ClaudeNarrativeError,
  ClaudeNarrativeProvider,
  parseNarrative,
} from './claude-narrative.provider.js';
import { TemplateNarrativeProvider } from './template-narrative.provider.js';
import type { NarrativeInput } from './narrative.types.js';
import type { Suitability } from '../suitability.rules.js';

const day = (overrides: Partial<DailyWeather> = {}): DailyWeather => ({
  date: '2026-11-17',
  tempMinC: 24,
  tempMaxC: 29,
  tempAvgC: 26,
  humidityAvg: 70,
  rainfallMm: 3,
  maxWindKmh: 10,
  descriptions: ['Cerah Berawan'],
  slotCount: 8,
  extreme: false,
  extremes: [],
  ...overrides,
});

const suitability = (overrides: Partial<Suitability> = {}): Suitability => ({
  score: 100,
  verdict: 'BISA',
  perDay: [
    {
      date: '2026-11-17',
      score: 100,
      verdict: 'BISA',
      factors: { temperature: 1, rainfall: 1, humidity: 1, extreme: 1 },
      notes: [],
    },
  ],
  limitingFactors: [],
  bestWindow: { start: '2026-11-17', end: '2026-11-17' },
  ...overrides,
});

const mkInput = (overrides: Partial<NarrativeInput> = {}): NarrativeInput => ({
  crop: {
    name: 'kangkung',
    tempMinC: 20,
    tempMaxC: 30,
    humidityMin: 60,
    humidityMax: 85,
    rainfallMinMm: 2,
    rainfallMaxMm: 5,
  },
  adm4: '31.71.01.1001',
  locationLabel: 'Gambir, Kota Adm. Jakarta Pusat',
  suitability: suitability(),
  days: [day()],
  stale: false,
  ...overrides,
});

const fakeConfig = (values: Record<string, string>): ConfigService =>
  ({
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
  }) as unknown as ConfigService;

describe('TemplateNarrativeProvider', () => {
  const provider = new TemplateNarrativeProvider();

  it('states the system verdict and the numbers behind it', async () => {
    const { narrative, source } = await provider.generate(mkInput());

    expect(source).toBe('TEMPLATE');
    expect(narrative.headline).toBe('Bisa ditanam');
    expect(narrative.reason).toContain('17 Nov 2026');
    expect(narrative.reason).toContain('24–29°C');
    expect(narrative.advice[0]).toBe('Waktu tanam terbaik: 17 Nov 2026.');
    expect(narrative.weatherSummary).toContain('hujan 3 mm');
  });

  it('offers a delay instead of a planting window when no day qualifies', async () => {
    const { narrative } = await provider.generate(
      mkInput({
        suitability: suitability({
          score: 49,
          verdict: 'KURANG_COCOK',
          perDay: [
            {
              date: '2026-11-17',
              score: 49,
              verdict: 'KURANG_COCOK',
              factors: { temperature: 0, rainfall: 1, humidity: 1, extreme: 1 },
              notes: ['Suhu maksimum 36°C melebihi batas 30°C untuk kangkung.'],
            },
          ],
          limitingFactors: [
            'Suhu maksimum 36°C melebihi batas 30°C untuk kangkung.',
          ],
          bestWindow: null,
        }),
      }),
    );

    expect(narrative.headline).toBe('Kurang cocok');
    expect(narrative.reason).toContain('Suhu maksimum 36°C');
    expect(narrative.advice[0]).toContain('Tunda tanam');
    expect(narrative.cautions).toContain(
      'Suhu maksimum 36°C melebihi batas 30°C untuk kangkung.',
    );
  });

  it('warns when the forecast is stale', async () => {
    const { narrative } = await provider.generate(mkInput({ stale: true }));

    expect(narrative.cautions[0]).toContain('data terakhir yang tersimpan');
  });
});

describe('ClaudeNarrativeProvider', () => {
  const okResponse = (text: string) =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: 'text', text }],
        usage: { input_tokens: 12, output_tokens: 34 },
      }),
    }) as unknown as Response;

  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('refuses to run without a key and a model id', async () => {
    const provider = new ClaudeNarrativeProvider(fakeConfig({}));

    expect(provider.configured).toBe(false);
    await expect(provider.generate(mkInput())).rejects.toBeInstanceOf(
      ClaudeNarrativeError,
    );
  });

  it('does not accept a key without an explicit model id', () => {
    const provider = new ClaudeNarrativeProvider(
      fakeConfig({ ANTHROPIC_API_KEY: 'sk-test' }),
    );

    expect(provider.configured).toBe(false);
  });

  it('parses the answer, forces the system verdict, and records usage', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okResponse(
        JSON.stringify({
          headline: 'Bisa ditanam',
          reason: 'Kondisi cuaca mendukung.',
          advice: ['Tanam pagi hari.'],
          weatherSummary: 'Cerah berawan.',
          cautions: [],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new ClaudeNarrativeProvider(
      fakeConfig({
        ANTHROPIC_API_KEY: 'sk-test',
        ANTHROPIC_MODEL: 'claude-test-model',
      }),
    );

    const result = await provider.generate(
      mkInput({ suitability: suitability({ verdict: 'KURANG_COCOK' }) }),
    );

    expect(result.source).toBe('CLAUDE');
    expect(result.model).toBe('claude-test-model');
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 34 });
    // The model said "Bisa ditanam"; the system said otherwise, and the system wins
    expect(result.narrative.headline).toBe('Kurang cocok');
    expect(result.narrative.reason).toBe('Kondisi cuaca mendukung.');

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('api.anthropic.com');
    const body = (init as { body?: string }).body ?? '';
    expect(body).toContain('verdictLabel');
  });

  it('throws on a non-2xx answer so the caller can fall back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        text: async () => 'rate limited',
      } as unknown as Response),
    );

    const provider = new ClaudeNarrativeProvider(
      fakeConfig({ ANTHROPIC_API_KEY: 'sk-test', ANTHROPIC_MODEL: 'm' }),
    );

    await expect(provider.generate(mkInput())).rejects.toThrow(/429/);
  });
});

describe('parseNarrative', () => {
  it('accepts JSON wrapped in a code fence', () => {
    const parsed = parseNarrative(
      '```json\n{"reason":"a","advice":[],"weatherSummary":"b","cautions":[]}\n```',
      'Bisa ditanam',
    );

    expect(parsed.headline).toBe('Bisa ditanam');
    expect(parsed.reason).toBe('a');
  });

  it('rejects an answer with no reason', () => {
    expect(() =>
      parseNarrative('{"advice":[],"weatherSummary":"b"}', 'Bisa ditanam'),
    ).toThrow(/reason/);
  });

  it('rejects text that is not JSON at all', () => {
    expect(() => parseNarrative('Menurut saya cocok.', 'Bisa ditanam')).toThrow(
      /JSON/,
    );
  });

  it('drops non-string advice items and caps the list', () => {
    const parsed = parseNarrative(
      JSON.stringify({
        reason: 'r',
        weatherSummary: 'w',
        advice: ['a', 2, '  ', 'b', 'c', 'd', 'e'],
        cautions: null,
      }),
      'Bisa ditanam',
    );

    expect(parsed.advice).toEqual(['a', 'b', 'c', 'd']);
    expect(parsed.cautions).toEqual([]);
  });
});
