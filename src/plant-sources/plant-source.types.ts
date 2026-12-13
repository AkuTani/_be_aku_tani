import { LightNeed } from '../generated/prisma/enums.js';

export type EvidenceSource = 'ECOCROP' | 'GBIF' | 'CURATED' | 'CLAUDE_SEARCH';

export type EvidenceValue<T> = {
  value: T;
  source: EvidenceSource;
  field: string;
  url: string;
  derivation?: string;
  verified?: boolean;
  confidence?: string;
  model?: string;
  prompt_version?: string;
};

export type EvidenceCitation = {
  source: EvidenceSource;
  title: string;
  url: string;
  retrieved_from?: string;
  retrieved_at: string;
};

export type PlantEvidence = {
  query: string;
  grounding: 'FULL' | 'TAXONOMY_ONLY';
  scientific_name: string;
  family?: string;
  gbif_usage_key?: number;
  ecocrop_code?: string;
  aliases: string[];
  facts: string[];
  values: {
    temp_min_c?: EvidenceValue<number>;

    temp_max_c?: EvidenceValue<number>;

    temp_absolute_min_c?: EvidenceValue<number>;

    temp_absolute_max_c?: EvidenceValue<number>;
    rain_min_mm?: EvidenceValue<number>;
    rain_max_mm?: EvidenceValue<number>;
    ph_min?: EvidenceValue<number>;
    ph_max?: EvidenceValue<number>;
    cycle_days_min?: EvidenceValue<number>;
    cycle_days_max?: EvidenceValue<number>;
    soil_texture?: EvidenceValue<string>;
    light_need?: EvidenceValue<LightNeed>;
    suitable_months?: EvidenceValue<string>;
  };
  citations: EvidenceCitation[];
};
