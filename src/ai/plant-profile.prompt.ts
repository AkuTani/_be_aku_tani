import { AiPlantProfileDto } from '../plants/dto/ai-plant-profile.dto.js';

export const PLANT_PROFILE_PROMPT_VERSION = 'plant-profile-v2';

export const PLANT_PROFILE_SYSTEM = [
  'You fill an Indonesian crop profile only after searching the web.',
  'Search Indonesian agricultural sources for this plant in the Indonesian climate before writing any number.',
  'Do not answer numeric fields from memory.',
  'If a source does not support a field, omit that field. Never invent a plausible number.',
  'wind_max_kmh and water_need are often absent from articles. Omit them instead of guessing.',
  'description and soil_notes must be in Indonesian. scientific_name may be an empty string if uncertain.',
].join(' ');

export function plantProfileInput(name: string): string {
  return [
    `Plant name: ${name}`,
    'Do not rename the plant.',
    'Temperature in Celsius. Humidity in percent. wind_max_kmh in km/h.',
    'rain_tolerance is the maximum tolerated rain: NONE, LIGHT, MODERATE, or HEAVY.',
    'water_need is LOW, MEDIUM, or HIGH only when a source states the water requirement.',
    'suitable_months is month numbers 1-12, comma-separated.',
  ].join('\n');
}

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
