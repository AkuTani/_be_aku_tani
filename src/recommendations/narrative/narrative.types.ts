import type { DailyWeather } from '../../weather/weather.types.js';
import type { CropThresholds, Suitability } from '../suitability.rules.js';

/**
 * Everything the narrator is allowed to know. The rules engine has already
 * decided; this input contains no raw 3-hourly forecast data, only the daily
 * aggregate, so the model has nothing to recompute.
 */
export type NarrativeInput = {
  crop: CropThresholds;
  adm4: string;
  locationLabel: string | null;
  suitability: Suitability;
  days: DailyWeather[];
  stale: boolean;
};

export type Narrative = {
  /** Forced to the system verdict label; the model cannot change it */
  headline: string;
  reason: string;
  advice: string[];
  weatherSummary: string;
  cautions: string[];
};

export type NarrativeSource = 'TEMPLATE' | 'CLAUDE';

export type NarrativeResult = {
  narrative: Narrative;
  source: NarrativeSource;
  model: string | null;
  promptVersion: string;
  usage: { inputTokens: number | null; outputTokens: number | null } | null;
  latencyMs: number;
};

export interface NarrativeProvider {
  readonly source: NarrativeSource;
  readonly promptVersion: string;
  generate(input: NarrativeInput): Promise<NarrativeResult>;
}

/** DI token: the app always has exactly one active provider. */
export const NARRATIVE_PROVIDER = Symbol('NARRATIVE_PROVIDER');
