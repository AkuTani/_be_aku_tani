/**
 * Shapes returned by BMKG's public forecast endpoint.
 * Only the fields we actually rely on are typed; the endpoint returns more.
 *
 * GET https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.01.1001
 */
export type BmkgLocation = {
  adm1?: string;
  adm2?: string;
  adm3?: string;
  adm4?: string;
  desa?: string;
  kecamatan?: string;
  kotkab?: string;
  provinsi?: string;
  lat?: number;
  lon?: number;
  timezone?: string;
};

export type BmkgSlot = {
  /** UTC, ISO-8601: "2026-11-16T13:00:00Z" */
  utc_datetime?: string;
  /** Local time as a plain string: "2026-11-16 20:00:00" */
  local_datetime?: string;
  /** Air temperature, °C */
  t?: number;
  /** Relative humidity, % */
  hu?: number;
  /** Precipitation for this ~3 hour slot, mm — NOT a daily total */
  tp?: number;
  /** Total cloud cover, % */
  tcc?: number;
  /** Wind speed, km/h */
  ws?: number;
  /** Wind direction, compass */
  wd?: string;
  /** BMKG weather code */
  weather?: number;
  /** "Cerah", "Hujan Ringan", … */
  weather_desc?: string;
};

export type BmkgForecastResponse = {
  lokasi?: BmkgLocation;
  data?: Array<{
    lokasi?: BmkgLocation;
    /** Groups of slots, one group per forecast day */
    cuaca?: BmkgSlot[][];
  }>;
};

/**
 * One local day (Asia/Jakarta) of forecast, aggregated from the 3-hourly slots.
 * This — not the raw slot list — is what the rules engine and the model see.
 */
export type DailyWeather = {
  /** YYYY-MM-DD, local date */
  date: string;
  tempMinC: number;
  tempMaxC: number;
  tempAvgC: number;
  humidityAvg: number;
  /** Sum of every slot's `tp` for this local date, mm/day */
  rainfallMm: number;
  maxWindKmh: number;
  /** Distinct descriptions, in the order BMKG returned them */
  descriptions: string[];
  slotCount: number;
  extreme: boolean;
  /** Human-readable reasons the day was flagged, e.g. ["hujan sangat lebat"] */
  extremes: string[];
};

export type ForecastBundle = {
  adm4: string;
  location: BmkgLocation | null;
  days: DailyWeather[];
  fetchedAt: string;
  /** true when the upstream call failed and this is a cached, older answer */
  stale: boolean;
};
