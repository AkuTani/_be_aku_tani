import type { BmkgForecastResponse, BmkgSlot, DailyWeather } from './weather.types.js';

/**
 * Extreme-weather thresholds, cited in the paper. Deliberately simple and
 * explicit: a day is flagged when any of these hold, and the flag contributes a
 * fixed penalty in the rules engine instead of an opaque model judgement.
 */
export const EXTREME_RAINFALL_MM = 50; // per day, BMKG "hujan sangat lebat" class
export const EXTREME_TEMP_MAX_C = 35;
export const EXTREME_TEMP_MIN_C = 10; // frost risk in highland plots
export const EXTREME_WIND_KMH = 40;
const EXTREME_DESCRIPTION = /petir|badai|angin kencang/i;

type Accumulator = {
  date: string;
  temps: number[];
  humidity: number[];
  rainfall: number;
  wind: number;
  descriptions: string[];
  slotCount: number;
};

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/** Every slot of every day group, in the order BMKG returned them. */
export function flattenSlots(response: BmkgForecastResponse): BmkgSlot[] {
  return (response.data ?? []).flatMap((day) => (day.cuaca ?? []).flat());
}

/**
 * Collapses the 3-hourly slot list into local-calendar-day features.
 *
 * BMKG's `tp` is precipitation for a single ~3 hour slot, so it MUST be summed
 * per day before it is compared against crop water thresholds. Comparing a slot
 * value to a daily figure understates rainfall by roughly 8x.
 */
export function aggregateDaily(response: BmkgForecastResponse): DailyWeather[] {
  const byDate = new Map<string, Accumulator>();

  for (const slot of flattenSlots(response)) {
    const local = slot.local_datetime;
    if (!local || local.length < 10) {
      continue;
    }

    const date = local.slice(0, 10);
    const bucket =
      byDate.get(date) ??
      ({
        date,
        temps: [],
        humidity: [],
        rainfall: 0,
        wind: 0,
        descriptions: [],
        slotCount: 0,
      } satisfies Accumulator);

    if (typeof slot.t === 'number' && Number.isFinite(slot.t)) {
      bucket.temps.push(slot.t);
    }
    if (typeof slot.hu === 'number' && Number.isFinite(slot.hu)) {
      bucket.humidity.push(slot.hu);
    }
    if (typeof slot.tp === 'number' && Number.isFinite(slot.tp)) {
      bucket.rainfall += slot.tp;
    }
    if (typeof slot.ws === 'number' && Number.isFinite(slot.ws)) {
      bucket.wind = Math.max(bucket.wind, slot.ws);
    }
    if (slot.weather_desc && !bucket.descriptions.includes(slot.weather_desc)) {
      bucket.descriptions.push(slot.weather_desc);
    }
    bucket.slotCount += 1;

    byDate.set(date, bucket);
  }

  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((bucket) => {
      const tempMinC = bucket.temps.length ? round(Math.min(...bucket.temps)) : Number.NaN;
      const tempMaxC = bucket.temps.length ? round(Math.max(...bucket.temps)) : Number.NaN;
      const tempAvgC = bucket.temps.length
        ? round(bucket.temps.reduce((sum, value) => sum + value, 0) / bucket.temps.length)
        : Number.NaN;
      const humidityAvg = bucket.humidity.length
        ? round(bucket.humidity.reduce((sum, value) => sum + value, 0) / bucket.humidity.length)
        : Number.NaN;
      const rainfallMm = round(bucket.rainfall);

      const extremes: string[] = [];
      if (rainfallMm >= EXTREME_RAINFALL_MM) {
        extremes.push('hujan sangat lebat');
      }
      if (tempMaxC >= EXTREME_TEMP_MAX_C) {
        extremes.push('suhu sangat tinggi');
      }
      if (tempMinC <= EXTREME_TEMP_MIN_C) {
        extremes.push('suhu sangat rendah');
      }
      if (bucket.wind >= EXTREME_WIND_KMH) {
        extremes.push('angin kencang');
      }
      if (bucket.descriptions.some((text) => EXTREME_DESCRIPTION.test(text))) {
        extremes.push('potensi hujan petir');
      }

      return {
        date: bucket.date,
        tempMinC,
        tempMaxC,
        tempAvgC,
        humidityAvg,
        rainfallMm,
        maxWindKmh: round(bucket.wind),
        descriptions: bucket.descriptions,
        slotCount: bucket.slotCount,
        extreme: extremes.length > 0,
        extremes: [...new Set(extremes)],
      } satisfies DailyWeather;
    });
}
