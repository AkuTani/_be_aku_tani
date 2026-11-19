import type { SuitabilityVerdict } from './suitability.rules.js';
import type { NarrativeSource } from './narrative/narrative.types.js';

/** One forecast day, as shown to the user and stored on the row. */
export type RecommendationDay = {
  date: string;
  score: number;
  verdict: SuitabilityVerdict;
  tempMinC: number | null;
  tempMaxC: number | null;
  humidityAvg: number | null;
  rainfallMm: number | null;
  notes: string[];
};

export type RecommendationResponse = {
  id: number;
  crop: {
    id: number;
    name: string;
    nameEn: string | null;
    latinName: string | null;
    category: string | null;
  };
  location: { adm4: string; label: string | null };

  verdict: SuitabilityVerdict;
  /** "Bisa ditanam" | "Kurang cocok" | "Tidak disarankan" */
  verdictLabel: string;
  score: number;

  headline: string;
  reason: string;
  advice: string[];
  weatherSummary: string;
  cautions: string[];

  limitingFactors: string[];
  bestWindow: { start: string; end: string } | null;
  perDay: RecommendationDay[];

  narrative: {
    source: NarrativeSource;
    model: string | null;
    promptVersion: string;
    latencyMs: number | null;
    inputTokens: number | null;
    outputTokens: number | null;
  };

  weather: { fetchedAt: string; stale: boolean };
  createdAt: string;
};
