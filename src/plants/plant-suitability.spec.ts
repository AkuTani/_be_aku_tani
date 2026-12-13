import {
  evaluateSuitability,
  parseBmkgForecast,
  parseBmkgForecastDays,
  rainFromDescription,
} from './plant-suitability.js';

const slot = (
  local_datetime: string,
  t: number,
  hu: number,
  ws: number,
  weather_desc: string,
  tp = 0,
) => ({ local_datetime, t, hu, ws, weather_desc, tp });

const body = {
  lokasi: {
    adm4: '31.75.09.1001',
    desa: 'Ciracas',
    timezone: 'Asia/Jakarta',
  },
  data: [
    {
      cuaca: [
        [
          slot('2026-12-02 08:00:00', 30, 70, 5, 'Berawan'),
          slot('2026-12-02 11:00:00', 31, 72, 6, 'Cerah'),
          slot('2026-12-02 14:00:00', 30, 75, 7, 'Hujan Ringan', 1),
        ],
      ],
    },
  ],
};

describe('plant suitability', () => {
  it('selects slots inside the next 24 hours', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));

    expect(forecast.slots).toHaveLength(3);
    expect(forecast.localMonth).toBe(12);
    expect(forecast.warnings).toContain('partial_window');
  });

  it('marks stale forecasts instead of reusing old slots', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-05T00:00:00Z'));

    expect(forecast.slots).toHaveLength(0);
    expect(forecast.warnings).toContain('stale_forecast');
  });

  it('passes when the plant fits the forecast', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 35,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: 20,
        rain_tolerance: 'MODERATE',
        suitable_months: '12',
        verified: true,
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(true);
  });

  it('warns when slots leave the optimal range but stay within the absolute range', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 30,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: null,
        rain_tolerance: 'MODERATE',
        suitable_months: '12',
        source_refs: {
          values: {
            temp_absolute_min_c: { value: 10 },
            temp_absolute_max_c: { value: 36 },
          },
        },
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(true);
    expect(
      result.checks.find((check) => check.field === 'temperature')?.status,
    ).toBe('warn');
  });

  it('fails when a slot leaves the absolute temperature range', () => {
    const hot = {
      ...body,
      data: [
        {
          cuaca: [[slot('2026-12-02 08:00:00', 40, 70, 5, 'Cerah')]],
        },
      ],
    };
    const forecast = parseBmkgForecast(hot, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 30,
        humidity_min_pct: null,
        humidity_max_pct: null,
        wind_max_kmh: null,
        rain_tolerance: null,
        suitable_months: '12',
        source_refs: {
          values: {
            temp_absolute_min_c: { value: 10 },
            temp_absolute_max_c: { value: 36 },
          },
        },
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(false);
    expect(
      result.checks.find((check) => check.field === 'temperature')?.status,
    ).toBe('fail');
  });

  it('warns when the weather provides too little light', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 35,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: null,
        rain_tolerance: 'MODERATE',
        light_need: 'FULL_SUN',
        suitable_months: '12',
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(true);
    expect(result.checks.find((check) => check.field === 'light')?.status).toBe(
      'warn',
    );
  });

  it('fails when the month is outside the planting window', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 35,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: null,
        rain_tolerance: 'MODERATE',
        suitable_months: '1,2,3',
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(false);
    expect(result.checks.find((check) => check.field === 'month')?.status).toBe(
      'fail',
    );
  });

  it('skips wind when the plant has no wind limit', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: 20,
        temp_max_c: 35,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: null,
        rain_tolerance: 'MODERATE',
        suitable_months: '12',
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(true);
    expect(result.checks.find((check) => check.field === 'wind')?.status).toBe(
      'skipped',
    );
  });

  it('maps BMKG rain descriptions', () => {
    expect(rainFromDescription('Hujan Lebat')).toBe('HEAVY');
    expect(rainFromDescription('Hujan Sedang')).toBe('MODERATE');
    expect(rainFromDescription('Hujan Ringan')).toBe('LIGHT');
    expect(rainFromDescription('Berawan')).toBe('NONE');
  });

  it('does not pass when the core checks are skipped', () => {
    const forecast = parseBmkgForecast(body, new Date('2026-12-02T00:00:00Z'));
    const result = evaluateSuitability(
      {
        temp_min_c: null,
        temp_max_c: null,
        humidity_min_pct: null,
        humidity_max_pct: null,
        wind_max_kmh: null,
        rain_tolerance: null,
        suitable_months: '12',
      },
      forecast.slots,
      forecast.localMonth,
    );

    expect(result.suitable).toBe(false);
  });

  it('raises the rain category when tp is high', () => {
    const heavyDrizzle = {
      ...body,
      data: [
        {
          cuaca: [[slot('2026-12-02 08:00:00', 30, 70, 5, 'Berawan', 5)]],
        },
      ],
    };
    const forecast = parseBmkgForecast(
      heavyDrizzle,
      new Date('2026-12-02T00:00:00Z'),
    );

    expect(forecast.slots[0].rain).toBe('MODERATE');
  });

  it('splits the forecast into three local days', () => {
    const daySlots = (date: string) =>
      Array.from({ length: 8 }, (_, index) =>
        slot(
          `${date} ${String(index * 3).padStart(2, '0')}:00:00`,
          30,
          70,
          5,
          'Cerah',
        ),
      );

    const multiDay = {
      lokasi: {
        adm4: '31.75.09.1001',
        desa: 'Ciracas',
        timezone: 'Asia/Jakarta',
      },
      data: [
        {
          cuaca: [
            daySlots('2026-12-03').slice(3),
            daySlots('2026-12-04'),
            daySlots('2026-12-05'),
          ],
        },
      ],
    };

    const forecast = parseBmkgForecastDays(
      multiDay,
      new Date('2026-12-03T00:00:00Z'),
      3,
    );

    expect(forecast.days.map((day) => day.date)).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    expect(forecast.days[0].warnings).toContain('partial_day');
    expect(forecast.days[1].slots).toHaveLength(8);
  });

  it('marks days without slots as no_data', () => {
    const forecast = parseBmkgForecastDays(
      body,
      new Date('2026-12-02T00:00:00Z'),
      3,
    );

    expect(forecast.days[1].warnings).toContain('no_data');
    expect(forecast.days[2].warnings).toContain('no_data');
  });
});
