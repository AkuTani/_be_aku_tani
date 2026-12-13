import { AiPlantProfileDto } from '../plants/dto/ai-plant-profile.dto.js';
import { descriptionFromEvidence } from '../plants/plant-profile.from-evidence.js';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';

export const PLANT_PROFILE_PROMPT_VERSION = 'plant-profile-v3';

export const PLANT_DESCRIPTION_SYSTEM = [
  'You rewrite a draft plant description into natural Indonesian for a farmer-facing crop database.',
  'Use only the DRAFT and FACTS in the user message.',
  'Do not add facts, numbers, places, pests, diseases, or cultivation steps.',
  'Every number in your output must already appear in the DRAFT or FACTS.',
  'Write 2-3 sentences, plain Indonesian, no markdown, no bullet points.',
  'If the draft says agronomic data is unavailable, keep that meaning.',
].join(' ');

export function plantDescriptionInput(evidence: PlantEvidence): string {
  return [
    `Plant: ${evidence.scientific_name}`,
    'DRAFT:',
    descriptionFromEvidence(evidence),
    'FACTS:',
    ...evidence.facts.map((fact) => `- ${fact}`),
  ].join('\n');
}

export const PLANT_DESCRIPTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    description: { type: 'string' },
  },
  required: ['description'],
} as const;

const OPTIONAL_GROUNDED_FIELDS = [
  'temp_min_c',
  'temp_max_c',
  'humidity_min_pct',
  'humidity_max_pct',
  'wind_max_kmh',
  'rain_tolerance',
  'water_need',
  'light_need',
  'suitable_months',
] as const;

export function omittedGroundedFields(dto: AiPlantProfileDto): string[] {
  return OPTIONAL_GROUNDED_FIELDS.filter(
    (field) => dto[field] == null || dto[field] === '',
  );
}
