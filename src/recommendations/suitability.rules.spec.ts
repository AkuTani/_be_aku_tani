import { describe, expect, it } from 'vitest';
import type { DailyWeather } from '../weather/weather.types.js';
import {
  scoreSuitability,
  VERDICT_LABEL,
  type CropThresholds,
} from './suitability.rules.js';

const crop: CropThresholds = {
  name: 'kangkung',
  tempMinC: 20,
  tempMaxC: 30,
  humidityMin: 60,
  humidityMax: 85,
  rainfallMinMm: 2,
  rainfallMaxMm: 5,
};

const mkDay = (overrides: Partial<DailyWeather> = {}): DailyWeather => ({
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

describe('scoreSuitability', () => {
  it('scores a day inside every threshold as 100 / Bisa ditanam', () => {
    const result = scoreSuitability(crop, [mkDay()]);

    expect(result.score).toBe(100);
    expect(result.verdict).toBe('BISA');
    expect(result.perDay[0].notes).toEqual([]);
    expect(result.bestWindow).toEqual({
      start: '2026-11-17',
      end: '2026-11-17',
    });
  });

  it('refuses to call a day with a failed temperature factor plantable', () => {
    const result = scoreSuitability(crop, [mkDay({ tempMaxC: 36 })]);

    // 0.7 * weighted(70) + 0.3 * weakest(0) — the weighting alone would say 70
    expect(result.perDay[0].score).toBe(49);
    expect(result.verdict).toBe('KURANG_COCOK');
    expect(result.limitingFactors).toContain(
      'Suhu maksimum 36°C melebihi batas 30°C untuk kangkung.',
    );
  });

  it('never rates an extreme-weather day as plantable', () => {
    const result = scoreSuitability(crop, [
      mkDay({ extreme: true, extremes: ['hujan sangat lebat'] }),
    ]);

    expect(result.perDay[0].score).toBe(56);
    expect(result.verdict).toBe('KURANG_COCOK');
    expect(result.limitingFactors).toContain(
      'Cuaca ekstrem (hujan sangat lebat).',
    );
  });

  it('reports a dry day as a rainfall limitation', () => {
    const result = scoreSuitability(crop, [mkDay({ rainfallMm: 0.5 })]);

    expect(result.perDay[0].score).toBe(62);
    expect(result.limitingFactors).toContain(
      'Curah hujan 0.5 mm/hari di bawah kebutuhan 2 mm/hari.',
    );
  });

  it('reports excessive humidity rather than silently passing it', () => {
    const result = scoreSuitability(crop, [mkDay({ humidityAvg: 100 })]);

    expect(result.perDay[0].factors.humidity).toBe(0);
    expect(result.verdict).toBe('KURANG_COCOK');
    expect(result.limitingFactors).toContain(
      'Kelembapan rata-rata 100% di luar rentang 60–85%.',
    );
  });

  it('renormalises over the factors a crop actually has', () => {
    const rainfallOnly: CropThresholds = {
      name: 'tanaman baru',
      tempMinC: null,
      tempMaxC: null,
      humidityMin: null,
      humidityMax: null,
      rainfallMinMm: 2,
      rainfallMaxMm: 5,
    };

    const result = scoreSuitability(rainfallOnly, [mkDay()]);

    // Missing thresholds must not be treated as a zero score
    expect(result.perDay[0].factors.temperature).toBeNull();
    expect(result.perDay[0].factors.humidity).toBeNull();
    expect(result.score).toBe(100);
    expect(result.verdict).toBe('BISA');
  });

  it('floors a crop with no usable thresholds instead of guessing', () => {
    const empty: CropThresholds = {
      name: 'entah',
      tempMinC: null,
      tempMaxC: null,
      humidityMin: null,
      humidityMax: null,
      rainfallMinMm: null,
      rainfallMaxMm: null,
    };

    const result = scoreSuitability(empty, [mkDay()]);

    expect(result.score).toBe(0);
    expect(result.verdict).toBe('TIDAK_DISARANKAN');
    expect(result.limitingFactors).toContain(
      'Profil tanaman belum lengkap untuk dinilai.',
    );
  });

  it('handles an empty forecast without throwing', () => {
    const result = scoreSuitability(crop, []);

    expect(result.score).toBe(0);
    expect(result.verdict).toBe('TIDAK_DISARANKAN');
    expect(result.perDay).toEqual([]);
    expect(result.bestWindow).toBeNull();
    expect(result.limitingFactors).toEqual([
      'Data prakiraan cuaca tidak tersedia.',
    ]);
  });

  it('averages the horizon but takes the first usable planting window', () => {
    const result = scoreSuitability(crop, [
      mkDay({ date: '2026-11-17' }),
      mkDay({ date: '2026-11-18', tempMaxC: 36 }),
      mkDay({ date: '2026-11-19' }),
    ]);

    expect(result.perDay.map((day) => day.score)).toEqual([100, 49, 100]);
    expect(result.score).toBe(83);
    expect(result.bestWindow).toEqual({
      start: '2026-11-17',
      end: '2026-11-17',
    });
  });

  it('extends the window over consecutive good days', () => {
    const result = scoreSuitability(crop, [
      mkDay({ date: '2026-11-17' }),
      mkDay({ date: '2026-11-18' }),
      mkDay({ date: '2026-11-19', rainfallMm: 40 }),
    ]);

    expect(result.bestWindow).toEqual({
      start: '2026-11-17',
      end: '2026-11-18',
    });
  });

  it('deduplicates identical limitations across days', () => {
    const result = scoreSuitability(crop, [
      mkDay({ date: '2026-11-17', tempMaxC: 36 }),
      mkDay({ date: '2026-11-18', tempMaxC: 36 }),
    ]);

    expect(
      result.limitingFactors.filter((note) => note.startsWith('Suhu maksimum')),
    ).toHaveLength(1);
  });

  it('exposes an Indonesian label for every verdict', () => {
    expect(VERDICT_LABEL.BISA).toBe('Bisa ditanam');
    expect(VERDICT_LABEL.KURANG_COCOK).toBe('Kurang cocok');
    expect(VERDICT_LABEL.TIDAK_DISARANKAN).toBe('Tidak disarankan');
  });
});
