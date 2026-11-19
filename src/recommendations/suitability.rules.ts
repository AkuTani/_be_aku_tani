import type { DailyWeather } from '../weather/weather.types.js';

/**
 * The verdict is decided here, never by the model. The model only explains it.
 * Same crop + same forecast = same answer, which is what makes this testable
 * and what makes a results table in the paper possible at all.
 *
 * Crops are compared against the *daily* aggregate from weather.aggregate.ts.
 * `rainfallMinMm/rainfallMaxMm` describe preferred daily rainfall, not total
 * crop water requirement — that approximation is a known limitation and is
 * stated in the paper instead of being hidden.
 */

export type SuitabilityVerdict = 'BISA' | 'KURANG_COCOK' | 'TIDAK_DISARANKAN';

export type CropThresholds = {
  name: string;
  tempMinC: number | null;
  tempMaxC: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
  rainfallMinMm: number | null;
  rainfallMaxMm: number | null;
};

export type FactorName = 'temperature' | 'rainfall' | 'humidity' | 'extreme';

export type DayScore = {
  date: string;
  score: number;
  verdict: SuitabilityVerdict;
  /** 0..1 per factor, null when the crop has no threshold for it */
  factors: Record<FactorName, number | null>;
  notes: string[];
};

export type Suitability = {
  score: number;
  verdict: SuitabilityVerdict;
  perDay: DayScore[];
  limitingFactors: string[];
  bestWindow: { start: string; end: string } | null;
};

export const BISA_SCORE = 70;
export const KURANG_COCOK_SCORE = 40;

/** Score weight per factor; the total is renormalised over present factors. */
export const WEIGHTS: Record<FactorName, number> = {
  temperature: 30,
  rainfall: 30,
  humidity: 20,
  extreme: 20,
};

/** How far outside a bound a value can go before that factor scores 0. */
const TEMP_TOLERANCE_C = 4;
const HUMIDITY_TOLERANCE_PCT = 15;
const RAINFALL_LOW_TOLERANCE_MM = 1.5;
const RAINFALL_HIGH_TOLERANCE_MM = 5;

/** A factor below this contributes a line to `limitingFactors`. */
const NOTE_THRESHOLD = 0.7;

export const VERDICT_LABEL: Record<SuitabilityVerdict, string> = {
  BISA: 'Bisa ditanam',
  KURANG_COCOK: 'Kurang cocok',
  TIDAK_DISARANKAN: 'Tidak disarankan',
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round = (value: number) => Math.round(value);

const verdictFor = (score: number): SuitabilityVerdict => {
  if (score >= BISA_SCORE) return 'BISA';
  if (score >= KURANG_COCOK_SCORE) return 'KURANG_COCOK';
  return 'TIDAK_DISARANKAN';
};

/** 1 inside [min, max], falling linearly to 0 at `tolerance` beyond a bound. */
function bandScore(
  value: number,
  min: number | null,
  max: number | null,
  tolerance: number,
): number | null {
  if (!Number.isFinite(value) || (min === null && max === null)) {
    return null;
  }
  if (min !== null && value < min) {
    return clamp01(1 - (min - value) / tolerance);
  }
  if (max !== null && value > max) {
    return clamp01(1 - (value - max) / tolerance);
  }
  return 1;
}

function rainfallScore(
  value: number,
  min: number | null,
  max: number | null,
): number | null {
  if (!Number.isFinite(value) || (min === null && max === null)) {
    return null;
  }
  if (min !== null && value < min) {
    return clamp01(1 - (min - value) / Math.max(RAINFALL_LOW_TOLERANCE_MM, min));
  }
  if (max !== null && value > max) {
    return clamp01(1 - (value - max) / Math.max(RAINFALL_HIGH_TOLERANCE_MM, max));
  }
  return 1;
}

function temperatureScore(day: DailyWeather, crop: CropThresholds): number | null {
  const tooCold = Number.isFinite(day.tempMinC)
    ? bandScore(day.tempMinC, crop.tempMinC, null, TEMP_TOLERANCE_C)
    : null;
  const tooHot = Number.isFinite(day.tempMaxC)
    ? bandScore(day.tempMaxC, null, crop.tempMaxC, TEMP_TOLERANCE_C)
    : null;

  const scores = [tooCold, tooHot].filter((value): value is number => value !== null);
  return scores.length ? Math.min(...scores) : null;
}

/**
 * Binary on purpose: a day with any extreme signal (very heavy rain, storm,
 * gale, frost risk) is never rated plantable, no matter how good the averages
 * look. Partial credit here produced "Bisa ditanam" on thunderstorm days.
 */
function extremeScore(day: DailyWeather): number {
  return day.extreme ? 0 : 1;
}

/** Scores one day and produces the Indonesian lines a farmer can act on. */
export function scoreDay(day: DailyWeather, crop: CropThresholds): DayScore {
  const factors: Record<FactorName, number | null> = {
    temperature: temperatureScore(day, crop),
    rainfall: rainfallScore(day.rainfallMm, crop.rainfallMinMm, crop.rainfallMaxMm),
    humidity: bandScore(
      day.humidityAvg,
      crop.humidityMin,
      crop.humidityMax,
      HUMIDITY_TOLERANCE_PCT,
    ),
    extreme: extremeScore(day),
  };

  const notes: string[] = [];

  if (factors.temperature !== null && factors.temperature < NOTE_THRESHOLD) {
    if (
      crop.tempMaxC !== null &&
      Number.isFinite(day.tempMaxC) &&
      day.tempMaxC > crop.tempMaxC
    ) {
      notes.push(
        `Suhu maksimum ${day.tempMaxC}°C melebihi batas ${crop.tempMaxC}°C untuk ${crop.name}.`,
      );
    }
    if (
      crop.tempMinC !== null &&
      Number.isFinite(day.tempMinC) &&
      day.tempMinC < crop.tempMinC
    ) {
      notes.push(
        `Suhu minimum ${day.tempMinC}°C di bawah batas ${crop.tempMinC}°C untuk ${crop.name}.`,
      );
    }
  }

  if (factors.rainfall !== null && factors.rainfall < NOTE_THRESHOLD) {
    if (crop.rainfallMinMm !== null && day.rainfallMm < crop.rainfallMinMm) {
      notes.push(
        `Curah hujan ${day.rainfallMm} mm/hari di bawah kebutuhan ${crop.rainfallMinMm} mm/hari.`,
      );
    } else if (crop.rainfallMaxMm !== null && day.rainfallMm > crop.rainfallMaxMm) {
      notes.push(
        `Curah hujan ${day.rainfallMm} mm/hari melebihi batas ${crop.rainfallMaxMm} mm/hari.`,
      );
    }
  }

  if (factors.humidity !== null && factors.humidity < NOTE_THRESHOLD) {
    const range = [crop.humidityMin, crop.humidityMax].filter(
      (value): value is number => value !== null,
    );
    notes.push(
      `Kelembapan rata-rata ${day.humidityAvg}% di luar rentang ${range.join('–')}%.`,
    );
  }

  if (day.extreme) {
    notes.push(`Cuaca ekstrem (${day.extremes.join(', ')}).`);
  }

  // The extreme factor is universal: it exists even for a crop with no numeric
  // thresholds, so it cannot be what makes a profile "scoreable".
  const hasThresholds =
    factors.temperature !== null ||
    factors.rainfall !== null ||
    factors.humidity !== null;

  if (!hasThresholds) {
    return {
      date: day.date,
      score: 0,
      verdict: 'TIDAK_DISARANKAN',
      factors,
      notes: ['Profil tanaman belum lengkap untuk dinilai.'],
    };
  }

  const present = (Object.keys(WEIGHTS) as FactorName[]).filter(
    (name) => factors[name] !== null,
  );
  const weightSum = present.reduce((sum, name) => sum + WEIGHTS[name], 0);

  // Weighted average alone lets one catastrophic factor be outvoted: a day at
  // 36 °C still scored 70 for a crop that tops out at 30 °C. Blending in the
  // weakest factor keeps a single failure visible in the number the user sees.
  const weighted =
    (present.reduce(
      (sum, name) => sum + WEIGHTS[name] * (factors[name] as number),
      0,
    ) /
      weightSum) *
    100;
  const weakest = Math.min(...present.map((name) => factors[name] as number)) * 100;

  const score = round(0.7 * weighted + 0.3 * weakest);

  return { date: day.date, score, verdict: verdictFor(score), factors, notes };
}

export function scoreSuitability(
  crop: CropThresholds,
  days: DailyWeather[],
): Suitability {
  if (days.length === 0) {
    return {
      score: 0,
      verdict: 'TIDAK_DISARANKAN',
      perDay: [],
      limitingFactors: ['Data prakiraan cuaca tidak tersedia.'],
      bestWindow: null,
    };
  }

  const perDay = days.map((day) => scoreDay(day, crop));
  const score = round(
    perDay.reduce((sum, day) => sum + day.score, 0) / perDay.length,
  );

  const limitingFactors: string[] = [];
  for (const day of perDay) {
    for (const note of day.notes) {
      if (!limitingFactors.includes(note)) {
        limitingFactors.push(note);
      }
    }
  }

  return {
    score,
    verdict: verdictFor(score),
    perDay,
    limitingFactors: limitingFactors.slice(0, 6),
    bestWindow: findBestWindow(perDay),
  };
}

/** The first contiguous run of days that clear BISA_SCORE, in forecast order. */
function findBestWindow(perDay: DayScore[]): { start: string; end: string } | null {
  let start: string | null = null;
  let end: string | null = null;

  for (const day of perDay) {
    if (day.score >= BISA_SCORE) {
      start ??= day.date;
      end = day.date;
    } else if (start !== null) {
      break;
    }
  }

  return start !== null && end !== null ? { start, end } : null;
}
