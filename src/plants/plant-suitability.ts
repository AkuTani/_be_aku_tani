import { RainTolerance } from '../generated/prisma/enums.js';

export type ForecastSlot = {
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
};

export type PlantRules = {
  temp_min_c: number | null;
  temp_max_c: number | null;
  humidity_min_pct: number | null;
  humidity_max_pct: number | null;
  wind_max_kmh: number | null;
  rain_tolerance: RainTolerance | null;
  suitable_months: string | null;
};

export type SuitabilityCheck = {
  field: 'temperature' | 'humidity' | 'wind' | 'rain' | 'month';
  status: 'pass' | 'fail' | 'skipped';
  reason: string;
};

const RAIN_RANK: Record<RainTolerance, number> = {
  NONE: 0,
  LIGHT: 1,
  MODERATE: 2,
  HEAVY: 3,
};

export function parseBmkgForecast(body: unknown): {
  location: ForecastLocation;
  slots: ForecastSlot[];
} {
  const record = body as {
    lokasi?: ForecastLocation;
    data?: Array<{ cuaca?: Array<Array<BmkgSlot>> }>;
  };
  const today = record.data?.[0]?.cuaca?.[0] ?? [];
  return {
    location: {
      adm4: record.lokasi?.adm4 ?? '',
      desa: record.lokasi?.desa,
      kecamatan: record.lokasi?.kecamatan,
      kotkab: record.lokasi?.kotkab,
    },
    slots: today.flatMap((slot) => {
      const parsed = toSlot(slot);
      return parsed ? [parsed] : [];
    }),
  };
}

export function evaluateSuitability(
  plant: PlantRules,
  slots: ForecastSlot[],
): { suitable: boolean; checks: SuitabilityCheck[] } {
  if (slots.length === 0) {
    return {
      suitable: false,
      checks: [
        {
          field: 'temperature',
          status: 'fail',
          reason: 'Prakiraan BMKG untuk 24 jam pertama kosong',
        },
      ],
    };
  }

  const checks = [
    temperatureCheck(plant, slots),
    humidityCheck(plant, slots),
    windCheck(plant, slots),
    rainCheck(plant, slots),
    monthCheck(plant, slots),
  ];
  const judged = checks.filter((check) => check.status !== 'skipped');
  return {
    suitable:
      judged.length > 0 && judged.every((check) => check.status === 'pass'),
    checks,
  };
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
  if (plant.temp_min_c == null || plant.temp_max_c == null) {
    return skipped('temperature', 'Rentang suhu tanaman belum ada');
  }
  const outside = slots.filter(
    (slot) =>
      slot.temperatureC < plant.temp_min_c! ||
      slot.temperatureC > plant.temp_max_c!,
  );
  if (outside.length === 0) {
    return {
      field: 'temperature',
      status: 'pass',
      reason: `Suhu ${range(slots.map((slot) => slot.temperatureC))}°C ada di dalam ${plant.temp_min_c}–${plant.temp_max_c}°C`,
    };
  }
  return {
    field: 'temperature',
    status: 'fail',
    reason: `Suhu ${outside[0].temperatureC}°C di luar ${plant.temp_min_c}–${plant.temp_max_c}°C`,
  };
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
  if (outside.length === 0) {
    return {
      field: 'humidity',
      status: 'pass',
      reason: `Kelembapan ${range(slots.map((slot) => slot.humidityPct))}% ada di dalam ${plant.humidity_min_pct}–${plant.humidity_max_pct}%`,
    };
  }
  return {
    field: 'humidity',
    status: 'fail',
    reason: `Kelembapan ${outside[0].humidityPct}% di luar ${plant.humidity_min_pct}–${plant.humidity_max_pct}%`,
  };
}

function windCheck(plant: PlantRules, slots: ForecastSlot[]): SuitabilityCheck {
  if (plant.wind_max_kmh == null) {
    return skipped('wind', 'Batas angin tanaman belum ada');
  }
  const maxWind = Math.max(...slots.map((slot) => slot.windKmh));
  if (maxWind <= plant.wind_max_kmh) {
    return {
      field: 'wind',
      status: 'pass',
      reason: `Angin maksimum ${maxWind} km/jam tidak melebihi ${plant.wind_max_kmh} km/jam`,
    };
  }
  return {
    field: 'wind',
    status: 'fail',
    reason: `Angin maksimum ${maxWind} km/jam melebihi ${plant.wind_max_kmh} km/jam`,
  };
}

function rainCheck(plant: PlantRules, slots: ForecastSlot[]): SuitabilityCheck {
  if (plant.rain_tolerance == null) {
    return skipped('rain', 'Toleransi hujan tanaman belum ada');
  }
  const worst = slots.reduce((current, slot) =>
    RAIN_RANK[slot.rain] > RAIN_RANK[current.rain] ? slot : current,
  );
  if (RAIN_RANK[worst.rain] <= RAIN_RANK[plant.rain_tolerance]) {
    return {
      field: 'rain',
      status: 'pass',
      reason: `Hujan terberat ${worst.weatherDesc} masih dalam toleransi ${plant.rain_tolerance}`,
    };
  }
  return {
    field: 'rain',
    status: 'fail',
    reason: `${worst.weatherDesc} melebihi toleransi ${plant.rain_tolerance}`,
  };
}

function monthCheck(
  plant: PlantRules,
  slots: ForecastSlot[],
): SuitabilityCheck {
  if (!plant.suitable_months) {
    return skipped('month', 'Bulan tanam belum ada');
  }
  const month = Number(slots[0].localDatetime.slice(5, 7));
  const months = plant.suitable_months.split(',').map((part) => Number(part));
  if (months.includes(month)) {
    return {
      field: 'month',
      status: 'pass',
      reason: `Bulan ${month} ada di daftar bulan tanam`,
    };
  }
  return {
    field: 'month',
    status: 'fail',
    reason: `Bulan ${month} tidak ada di daftar bulan tanam`,
  };
}

function skipped(
  field: SuitabilityCheck['field'],
  reason: string,
): SuitabilityCheck {
  return { field, status: 'skipped', reason };
}

function range(values: number[]): string {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? String(min) : `${min}–${max}`;
}

type BmkgSlot = {
  local_datetime?: string;
  t?: number;
  hu?: number;
  ws?: number;
  weather_desc?: string;
};

function toSlot(slot: BmkgSlot): ForecastSlot | null {
  if (
    !slot.local_datetime ||
    typeof slot.t !== 'number' ||
    typeof slot.hu !== 'number' ||
    typeof slot.ws !== 'number'
  ) {
    return null;
  }
  const weatherDesc = slot.weather_desc ?? 'Tidak diketahui';
  return {
    localDatetime: slot.local_datetime,
    temperatureC: slot.t,
    humidityPct: slot.hu,
    windKmh: slot.ws,
    rain: rainFromDescription(weatherDesc),
    weatherDesc,
  };
}
