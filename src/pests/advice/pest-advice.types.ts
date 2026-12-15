export const PEST_ADVICE_RISK_LEVELS = [
  'tidak_ada_hama',
  'rendah',
  'sedang',
  'tinggi',
] as const;

export type PestAdviceRiskLevel = (typeof PEST_ADVICE_RISK_LEVELS)[number];

export type PestAdviceFallbackReason =
  'below_threshold' | 'no_pest' | 'llm_error' | 'invalid_output';

export interface PestAdviceSourceRef {
  title: string;
  url: string;
}

export interface PestCatalogSnapshot {
  class_key: string;
  name_id: string;
  scientific_name: string | null;
  category: string | null;
  is_pest: boolean;
  symptoms: string;
  affected_plants: string;
  organic_solution: string;
  chemical_solution: string;
  prevention: string;
  sources: PestAdviceSourceRef[];
}

export interface PestDetectionSummary {
  class_key: string;
  confidence: number;
  count: number;
}

export interface PestAdviceInput {
  detections: PestDetectionSummary[];
  catalog: PestCatalogSnapshot[];
}

export interface PestAdviceRecommendation {
  class_key: string;
  name_id: string;
  reason: string;
  organic_solution: string;
  chemical_solution: string;
  prevention: string;
  sources: PestAdviceSourceRef[];
}

export interface PestAdviceResult {
  source: 'llm' | 'fallback';
  provider: 'gemini' | 'claude' | 'deterministic';
  model_id: string | null;
  prompt_version: string;
  fallback_reason: PestAdviceFallbackReason | null;
  risk_level: PestAdviceRiskLevel;
  summary: string;
  recommendations: PestAdviceRecommendation[];
  warnings: string[];
  generated_at: string;
  cached: boolean;
}
