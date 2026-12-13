import { LightNeed, RainTolerance } from '../generated/prisma/enums.js';

export type ForecastSlot = {
  time: number;
  localDatetime: string;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  rain: RainTolerance;
  weatherDesc: string;
};

export type ForecastLocation = {
  adm4: string;
  desa?: string;
  kecamatan?: string;
  kotkab?: string;
  timezone?: string;
};

export type PlantRules = {
  temp_min_c: number | null;
  temp_max_c: number | null;
  humidity_min_pct: number | null;
  humidity_max_pct: number | null;
  wind_max_kmh: number | null;
  rain_tolerance: RainTolerance | null;
  light_need?: string | null;
  suitable_months: string | null;
  verified?: boolean;
  source_refs?: unknown;
};

export type SuitabilityCheck = {
  group: 'weather' | 'season';
  field: 'temperature' | 'humidity' | 'wind' | 'rain' | 'light' | 'month';
  status: 'pass' | 'warn' | 'fail' | 'skipped';
  reason: string;
};

export type ForecastDay = {
  date: string;
  localMonth: number;
  slots: ForecastSlot[];
  warnings: string[];
};

const RAIN_RANK: Record<RainTolerance, number> = {
  NONE: 0,
  LIGHT: 1,
  MODERATE: 2,
  HEAVY: 3,
};

const SLOTS_PER_DAY = 8;
const OUTSIDE_TOLERANCE = 0.25;

type SourceRefsShape = {
  values?: {
    temp_absolute_min_c?: { value?: number };
    temp_absolute_max_c?: { value?: number };
  };
};

const LIGHT_RANK = {
  FULL_SUN: 2,
  PARTIAL_SHADE: 1,
  SHADE: 0,
} as const;

export function parseBmkgForecast(
  body: unknown,
  now: Date = new Date(),
  windowHours = 24,
): {
  location: ForecastLocation;
  slots: ForecastSlot[];
  localMonth: number;
  warnings: string[];
} {
  const record = body as {
    lokasi?: ForecastLocation;
    data?: Array<{ cuaca?: BmkgSlot[][] }>;
  };
  const timezone = record.lokasi?.timezone;
  const offset = offsetFor(timezone);
  const all = (record.data?.[0]?.cuaca ?? []).flat();
  const slots = all
    .map((slot) => toSlot(slot, offset))
    .filter((slot): slot is ForecastSlot => slot !== null)
    .sort((a, b) => a.time - b.time);

  const start = now.getTime();
  const end = start + windowHours * 60 * 60 * 1000;
  const maxSlots = Math.ceil(windowHours / 3);
  const inWindow = slots
    .filter((slot) => slot.time >= start && slot.time < end)
    .slice(0, maxSlots);

  const warnings: string[] = [];
  let selected = inWindow;
  if (inWindow.length === 0) {
    selected = [];
    warnings.push('stale_forecast');
  } else if (selected.length < Math.min(SLOTS_PER_DAY, maxSlots)) {
    warnings.push('partial_window');
  }

  return {
    location: {
      adm4: record.lokasi?.adm4 ?? '',
      desa: record.lokasi?.desa,
      kecamatan: record.lokasi?.kecamatan,
      kotkab: record.lokasi?.kotkab,
      timezone,
    },
    slots: selected,
    localMonth: localMonthFor(selected[0]?.localDatetime, now, timezone),
    warnings,
  };
}

export function parseBmkgForecastDays(
  body: unknown,
  now: Date = new Date(),
  days = 3,
): { location: ForecastLocation; days: ForecastDay[] } {
  const record = body as {
    lokasi?: ForecastLocation;
    data?: Array<{ cuaca?: BmkgSlot[][] }>;
  };
  const timezone = record.lokasi?.timezone;
  const offset = offsetFor(timezone);
  const all = (record.data?.[0]?.cuaca ?? []).flat();
  const slots = all
    .map((slot) => toSlot(slot, offset))
    .filter((slot): slot is ForecastSlot => slot !== null)
    .sort((a, b) => a.time - b.time);

  const totalDays = Math.min(Math.max(days, 1), 3);
  const today = localDateFor(now, timezone);
  const dates = Array.from({ length: totalDays }, (_, index) =>
    addDays(today, index),
  );
  const nowTime = now.getTime();

  return {
    location: {
      adm4: record.lokasi?.adm4 ?? '',
      desa: record.lokasi?.desa,
      kecamatan: record.lokasi?.kecamatan,
      kotkab: record.lokasi?.kotkab,
      timezone,
    },
    days: dates.map((date) => {
      const daySlots = slots.filter((slot) => {
        if (slot.localDatetime.slice(0, 10) !== date) {
          return false;
        }
        return date !== today || slot.time >= nowTime;
      });
      const warnings: string[] = [];
      if (daySlots.length === 0) {
        warnings.push('no_data');
      } else if (daySlots.length < SLOTS_PER_DAY) {
        warnings.push('partial_day');
      }

      return {
        date,
        localMonth: Number(date.slice(5, 7)),
        slots: daySlots,
        warnings,
      };
    }),
  };
}

export function evaluateSuitability(
  plant: PlantRules,
  slots: ForecastSlot[],
  localMonth: number,
): { suitable: boolean; checks: SuitabilityCheck[] } {
  if (slots.length === 0) {
    return {
      suitable: false,
      checks: [
        {
          group: 'weather',
          field: 'temperature',
          status: 'fail',
          reason: 'Prakiraan BMKG untuk periode ini tidak tersedia',
        },
      ],
    };
  }

  const checks = [
    temperatureCheck(plant, slots),
    lightCheck(plant, slots),
    humidityCheck(plant, slots),
    windCheck(plant, slots),
    rainCheck(plant, slots),
    monthCheck(plant, localMonth),
  ];

  const failed = checks.some((check) => check.status === 'fail');
  const temperatureChecked =
    checks.find((check) => check.field === 'temperature')?.status !== 'skipped';

  return {
    suitable: temperatureChecked && !failed,
    checks,
  };
}

export function profileFlags(
  plant: PlantRules,
  others: PlantRules[],
): string[] {
  const flags: string[] = [];
  const months = monthsOf(plant.suitable_months);
  if (months.length === 12) {
    flags.push('year_round_months');
  }

  const signature = profileSignature(plant);
  if (
    signature &&
    others.some((other) => profileSignature(other) === signature)
  ) {
    flags.push('duplicate_profile');
  }

  if (plant.verified === false) {
    flags.push('unverified_profile');
  }

  return flags;
}

export function rainFromDescription(description: string): RainTolerance {
  const text = description.toLowerCase();
  if (
    text.includes('lebat') ||
    text.includes('petir') ||
    text.includes('ekstrem')
  ) {
    return RainTolerance.HEAVY;
  }
  if (text.includes('sedang')) {
    return RainTolerance.MODERATE;
  }
  if (text.includes('ringan') || text.includes('hujan')) {
    return RainTolerance.LIGHT;
  }
  return RainTolerance.NONE;
}

function temperatureCheck(
  plant: PlantRules,
  slots: ForecastSlot[],
): SuitabilityCheck {
  const optimalMin = plant.temp_min_c;
  const optimalMax = plant.temp_max_c;
  const absolute = absoluteTemperatureRange(plant);

  if (optimalMin == null || optimalMax == null || optimalMin >= optimalMax) {
    if (!absolute) {
      return skipped('temperature', 'Rentang suhu tanaman belum ada');
    }

    const outside = slots.filter(
      (slot) =>
        slot.temperatureC < absolute.min || slot.temperatureC > absolute.max,
    );

    if (outside.length === 0) {
      return pass(
        'temperature',
        `Suhu ${range(slots.map((slot) => slot.temperatureC))}°C ada di dalam batas absolut ${absolute.min}–${absolute.max}°C`,
      );
    }

    return fail(
      'temperature',
      `${outside.length} dari ${slots.length} slot di luar batas absolut ${absolute.min}–${absolute.max}°C`,
    );
  }

  if (absolute) {
    const outsideAbsolute = slots.filter(
      (slot) =>
        slot.temperatureC < absolute.min || slot.temperatureC > absolute.max,
    );

    if (outsideAbsolute.length > 0) {
      return fail(
        'temperature',
        `${outsideAbsolute.length} dari ${slots.length} slot di luar batas absolut ${absolute.min}–${absolute.max}°C`,
      );
    }
  }

  const outside = slots.filter(
    (slot) => slot.temperatureC < optimalMin || slot.temperatureC > optimalMax,
  );
  const ratio = outside.length / slots.length;

  if (ratio === 0) {
    return pass(
      'temperature',
      `Suhu ${range(slots.map((slot) => slot.temperatureC))}°C ada di dalam rentang optimal ${optimalMin}–${optimalMax}°C`,
    );
  }

  if (ratio <= OUTSIDE_TOLERANCE) {
    return pass(
      'temperature',
      `${outside.length} dari ${slots.length} slot di luar optimal ${optimalMin}–${optimalMax}°C, masih dalam toleransi`,
    );
  }

  if (absolute) {
    return warn(
      'temperature',
      `${outside.length} dari ${slots.length} slot di luar optimal ${optimalMin}–${optimalMax}°C, tetapi masih dalam batas absolut ${absolute.min}–${absolute.max}°C`,
    );
  }

  return fail(
    'temperature',
    `${outside.length} dari ${slots.length} slot di luar rentang optimal ${optimalMin}–${optimalMax}°C`,
  );
}

function lightCheck(
  plant: PlantRules,
  slots: ForecastSlot[],
): SuitabilityCheck {
  const required = lightNeedRank(plant.light_need);

  if (required == null) {
    return skipped('light', 'Kebutuhan cahaya tanaman belum ada');
  }

  const below = slots.filter(
    (slot) => weatherLightRank(slot.weatherDesc) < required,
  ).length;
  const ratio = below / slots.length;

  if (ratio === 0) {
    return pass(
      'light',
      `Cuaca mendukung kebutuhan cahaya ${plant.light_need}`,
    );
  }

  if (ratio <= 0.5) {
    return pass(
      'light',
      `${below} dari ${slots.length} slot kurang cahaya, masih dalam toleransi`,
    );
  }

  return warn(
    'light',
    `${below} dari ${slots.length} slot kurang cahaya untuk kebutuhan ${plant.light_need}`,
  );
}

function humidityCheck(
  plant: PlantRules,
  slots: ForecastSlot[],
): SuitabilityCheck {
  if (plant.humidity_min_pct == null || plant.humidity_max_pct == null) {
    return skipped('humidity', 'Rentang kelembapan tanaman belum ada');
  }
  const outside = slots.filter(
    (slot) =>
      slot.humidityPct < plant.humidity_min_pct! ||
      slot.humidityPct > plant.humidity_max_pct!,
  );
  const ratio = outside.length / slots.length;
  if (ratio <= OUTSIDE_TOLERANCE) {
    return pass(
      'humidity',
      outside.length === 0
        ? `Kelembapan ${range(slots.map((slot) => slot.humidityPct))}% ada di dalam ${plant.humidity_min_pct}–${plant.humidity_max_pct}%`
        : `${outside.length} dari ${slots.length} slot di luar ${plant.humidity_min_pct}–${plant.humidity_max_pct}%, masih dalam toleransi`,
    );
  }
  return fail(
    'humidity',
    `${outside.length} dari ${slots.length} slot di luar ${plant.humidity_min_pct}–${plant.humidity_max_pct}%`,
  );
}

function windCheck(plant: PlantRules, slots: ForecastSlot[]): SuitabilityCheck {
  if (plant.wind_max_kmh == null) {
    return skipped('wind', 'Batas angin tanaman belum ada');
  }
  const maxWind = Math.max(...slots.map((slot) => slot.windKmh));
  if (maxWind <= plant.wind_max_kmh) {
    return pass(
      'wind',
      `Angin maksimum ${maxWind} km/jam tidak melebihi ${plant.wind_max_kmh} km/jam`,
    );
  }
  return fail(
    'wind',
    `Angin maksimum ${maxWind} km/jam melebihi ${plant.wind_max_kmh} km/jam`,
  );
}

function rainCheck(plant: PlantRules, slots: ForecastSlot[]): SuitabilityCheck {
  if (plant.rain_tolerance == null) {
    return skipped('rain', 'Toleransi hujan tanaman belum ada');
  }
  const worst = slots.reduce((current, slot) =>
    RAIN_RANK[slot.rain] > RAIN_RANK[current.rain] ? slot : current,
  );
  const label = `${worst.rain} (${worst.weatherDesc})`;
  if (RAIN_RANK[worst.rain] <= RAIN_RANK[plant.rain_tolerance]) {
    return pass(
      'rain',
      `Hujan terberat ${label} masih dalam toleransi ${plant.rain_tolerance}`,
    );
  }
  return fail('rain', `label melebihi toleransi ${plant.rain_tolerance}`);
}

function monthCheck(plant: PlantRules, localMonth: number): SuitabilityCheck {
  const months = monthsOf(plant.suitable_months);
  if (months.length === 0) {
    return {
      group: 'season',
      field: 'month',
      status: 'skipped',
      reason: 'Bulan tanam belum ada',
    };
  }
  if (months.includes(localMonth)) {
    return {
      group: 'season',
      field: 'month',
      status: 'pass',
      reason: `Bulan ${localMonth} ada di daftar bulan tanam`,
    };
  }
  return {
    group: 'season',
    field: 'month',
    status: 'fail',
    reason: `Bulan ${localMonth} tidak ada di daftar bulan tanam`,
  };
}

function pass(
  field: SuitabilityCheck['field'],
  reason: string,
): SuitabilityCheck {
  return { group: 'weather', field, status: 'pass', reason };
}

function fail(
  field: SuitabilityCheck['field'],
  reason: string,
): SuitabilityCheck {
  return { group: 'weather', field, status: 'fail', reason };
}

function warn(
  field: SuitabilityCheck['field'],
  reason: string,
): SuitabilityCheck {
  return { group: 'weather', field, status: 'warn', reason };
}

function skipped(
  field: SuitabilityCheck['field'],
  reason: string,
): SuitabilityCheck {
  return { group: 'weather', field, status: 'skipped', reason };
}

function absoluteTemperatureRange(
  plant: PlantRules,
): { min: number; max: number } | null {
  const refs = plant.source_refs as SourceRefsShape | null | undefined;
  const min = refs?.values?.temp_absolute_min_c?.value;
  const max = refs?.values?.temp_absolute_max_c?.value;

  if (typeof min !== 'number' || typeof max !== 'number' || min >= max) {
    return null;
  }

  return { min, max };
}

function lightNeedRank(value: string | null | undefined): number | null {
  if (value === LightNeed.FULL_SUN) return LIGHT_RANK.FULL_SUN;
  if (value === LightNeed.PARTIAL_SHADE) return LIGHT_RANK.PARTIAL_SHADE;
  if (value === LightNeed.SHADE) return LIGHT_RANK.SHADE;
  return null;
}

function weatherLightRank(description: string): number {
  const text = description.toLowerCase();

  if (text.includes('mendung')) return 0;
  if (text.includes('hujan') || text.includes('petir')) return 0;
  if (text.includes('cerah')) return 2;
  if (text.includes('berawan')) return 1;

  return 1;
}

function monthsOf(value: string | null): number[] {
  if (!value) {
    return [];
  }
  return [
    ...new Set(
      value
        .split(',')
        .map((part) => Number(part.trim()))
        .filter(
          (month) => Number.isInteger(month) && month >= 1 && month <= 12,
        ),
    ),
  ];
}

function profileSignature(plant: PlantRules): string | null {
  if (plant.temp_min_c == null || plant.temp_max_c == null) {
    return null;
  }
  return [
    plant.temp_min_c,
    plant.temp_max_c,
    plant.humidity_min_pct,
    plant.humidity_max_pct,
    plant.wind_max_kmh,
    plant.rain_tolerance,
    plant.light_need,
    plant.suitable_months,
  ].join('|');
}

function range(values: number[]): string {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? String(min) : `${min}–${max}`;
}

function localDateFor(now: Date, timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone ?? 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function addDays(date: string, offset: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset))
    .toISOString()
    .slice(0, 10);
}

function localMonthFor(
  localDatetime: string | undefined,
  now: Date,
  timezone?: string,
): number {
  if (localDatetime) {
    const month = Number(localDatetime.slice(5, 7));
    if (Number.isInteger(month) && month >= 1 && month <= 12) {
      return month;
    }
  }

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone ?? 'Asia/Jakarta',
      month: 'numeric',
    }).formatToParts(now);
    const month = Number(parts.find((part) => part.type === 'month')?.value);
    return Number.isInteger(month) ? month : now.getUTCMonth() + 1;
  } catch {
    return now.getUTCMonth() + 1;
  }
}

function offsetFor(timezone?: string): string {
  if (
    timezone?.includes('Jayapura') ||
    timezone === '+0900' ||
    timezone === '+09:00'
  ) {
    return '+09:00';
  }
  if (
    timezone?.includes('Makassar') ||
    timezone === '+0800' ||
    timezone === '+08:00'
  ) {
    return '+08:00';
  }
  return '+07:00';
}

type BmkgSlot = {
  local_datetime?: string;
  t?: number;
  hu?: number;
  ws?: number;
  tp?: number;
  weather_desc?: string;
};

function toSlot(slot: BmkgSlot, offset: string): ForecastSlot | null {
  if (
    !slot.local_datetime ||
    typeof slot.t !== 'number' ||
    typeof slot.hu !== 'number' ||
    typeof slot.ws !== 'number'
  ) {
    return null;
  }
  const iso = `${slot.local_datetime.replace(' ', 'T')}${offset}`;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) {
    return null;
  }
  const weatherDesc = slot.weather_desc ?? 'Tidak diketahui';
  return {
    time,
    localDatetime: slot.local_datetime,
    temperatureC: slot.t,
    humidityPct: slot.hu,
    windKmh: slot.ws,
    rain: rainFromSlot(weatherDesc, slot.tp),
    weatherDesc,
  };
}

function rainFromSlot(
  description: string,
  tp: number | undefined,
): RainTolerance {
  const base = rainFromDescription(description);
  if (tp == null || tp <= 0) {
    return base;
  }
  if (tp >= 8) {
    return RainTolerance.HEAVY;
  }
  if (tp >= 4 && RAIN_RANK[base] < RAIN_RANK[RainTolerance.MODERATE]) {
    return RainTolerance.MODERATE;
  }
  if (tp >= 0.5 && base === RainTolerance.NONE) {
    return RainTolerance.LIGHT;
  }
  return base;
}
