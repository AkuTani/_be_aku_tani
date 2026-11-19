import { describe, expect, it } from 'vitest';
import {
  aggregateDaily,
  EXTREME_RAINFALL_MM,
  flattenSlots,
} from './weather.aggregate.js';
import type { BmkgForecastResponse } from './weather.types.js';

/**
 * Trimmed from a real api.bmkg.go.id/publik/prakiraan-cuaca response: two day
 * groups, four slots each, with the fields the aggregation depends on.
 */
const response = {
  lokasi: {
    adm4: '31.71.01.1001',
    desa: 'Gambir',
    kecamatan: 'Gambir',
    kotkab: 'Kota Adm. Jakarta Pusat',
    provinsi: 'DKI Jakarta',
    timezone: 'Asia/Jakarta',
  },
  data: [
    {
      cuaca: [
        [
          { local_datetime: '2026-11-16 20:00:00', t: 28, hu: 83, tp: 0.2, ws: 5, weather_desc: 'Cerah' },
          { local_datetime: '2026-11-17 02:00:00', t: 26, hu: 90, tp: 0, ws: 4.6, weather_desc: 'Berawan' },
        ],
        [
          { local_datetime: '2026-11-17 08:00:00', t: 31, hu: 65, tp: 0.1, ws: 4.7, weather_desc: 'Cerah Berawan' },
          { local_datetime: '2026-11-17 14:00:00', t: 29, hu: 73, tp: 0.3, ws: 9.8, weather_desc: 'Hujan Ringan' },
        ],
      ],
    },
  ],
} satisfies BmkgForecastResponse;

describe('aggregateDaily', () => {
  it('groups slots into local calendar days, not UTC days', () => {
    const days = aggregateDaily(response);

    expect(days.map((day) => day.date)).toEqual(['2026-11-16', '2026-11-17']);
    expect(days[0].slotCount).toBe(1);
    expect(days[1].slotCount).toBe(3);
  });

  it('sums per-slot precipitation into a daily total', () => {
    const days = aggregateDaily(response);

    expect(days[0].rainfallMm).toBe(0.2);
    // 0 + 0.1 + 0.3, not max(0.3) and not the first slot only
    expect(days[1].rainfallMm).toBe(0.4);
  });

  it('derives min/max/avg temperature and average humidity', () => {
    const [, second] = aggregateDaily(response);

    expect(second.tempMinC).toBe(26);
    expect(second.tempMaxC).toBe(31);
    expect(second.tempAvgC).toBe(28.7);
    expect(second.humidityAvg).toBe(76);
  });

  it('keeps the distinct descriptions in BMKG order', () => {
    const [, second] = aggregateDaily(response);

    expect(second.descriptions).toEqual(['Berawan', 'Cerah Berawan', 'Hujan Ringan']);
  });

  it('flags a day at the extreme rainfall threshold', () => {
    const heavy = aggregateDaily({
      data: [
        {
          cuaca: [
            [
              { local_datetime: '2026-11-18 08:00:00', t: 30, hu: 88, tp: 30, ws: 10 },
              { local_datetime: '2026-11-18 14:00:00', t: 30, hu: 88, tp: 30, ws: 10 },
            ],
          ],
        },
      ],
    });

    expect(heavy[0].rainfallMm).toBe(60);
    expect(heavy[0].extreme).toBe(true);
    expect(heavy[0].extremes).toContain('hujan sangat lebat');
    expect(heavy[0].rainfallMm).toBeGreaterThanOrEqual(EXTREME_RAINFALL_MM);
  });

  it('flags thunderstorm descriptions and high wind', () => {
    const [day] = aggregateDaily({
      data: [
        {
          cuaca: [[{ local_datetime: '2026-11-18 14:00:00', t: 30, hu: 80, tp: 1, ws: 45, weather_desc: 'Hujan Petir' }]],
        },
      ],
    });

    expect(day.extreme).toBe(true);
    expect(day.extremes).toEqual(
      expect.arrayContaining(['angin kencang', 'potensi hujan petir']),
    );
  });

  it('ignores slots without a local timestamp instead of inventing a day', () => {
    const days = aggregateDaily({
      data: [{ cuaca: [[{ t: 30, hu: 80, tp: 1 }]] }],
    });

    expect(days).toEqual([]);
  });

  it('returns an empty list when BMKG sends no data', () => {
    expect(aggregateDaily({})).toEqual([]);
    expect(flattenSlots({})).toEqual([]);
  });
});
