import { BadRequestException } from '@nestjs/common';
import { soilTextureLabel } from '../plant-sources/format-utils.js';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';
import { AiPlantProfileDto } from './dto/ai-plant-profile.dto.js';
import { normalizePlantName, uniqueAliases } from './plant-name.js';

export function profileFromEvidence(
  evidence: PlantEvidence,
): AiPlantProfileDto {
  const profile = new AiPlantProfileDto();

  profile.scientific_name = evidence.scientific_name;
  profile.aliases = uniqueAliases(
    evidence.scientific_name,
    evidence.aliases,
  ).slice(0, 20);
  profile.description = descriptionFromEvidence(evidence);
  profile.temp_min_c =
    evidence.values.temp_min_c?.value ??
    evidence.values.temp_absolute_min_c?.value;
  profile.temp_max_c =
    evidence.values.temp_max_c?.value ??
    evidence.values.temp_absolute_max_c?.value;
  profile.light_need = evidence.values.light_need?.value;
  profile.suitable_months = evidence.values.suitable_months?.value;
  profile.soil_notes = soilNotesFromEvidence(evidence);

  return profile;
}

export function descriptionFromEvidence(evidence: PlantEvidence): string {
  if (evidence.grounding === 'TAXONOMY_ONLY') {
    const family = evidence.family ? ` dari famili ${evidence.family}` : '';
    return `${evidence.scientific_name} adalah tanaman${family}. Data agronomi (suhu, curah hujan, dan tanah) belum tersedia di sumber terpercaya.`;
  }

  return evidence.facts.join(' ');
}

export function soilNotesFromEvidence(
  evidence: PlantEvidence,
): string | undefined {
  const parts: string[] = [];
  const { ph_min, ph_max, soil_texture, cycle_days_min, cycle_days_max } =
    evidence.values;

  if (ph_min && ph_max) {
    parts.push(`pH tanah ${ph_min.value}–${ph_max.value}`);
  }
  if (soil_texture) {
    parts.push(`tekstur ${soilTextureLabel(soil_texture.value)}`);
  }
  if (cycle_days_min && cycle_days_max) {
    parts.push(
      `siklus tanam ${cycle_days_min.value}–${cycle_days_max.value} hari`,
    );
  }

  return parts.length > 0 ? `${parts.join('; ')}.` : undefined;
}

const NUMERIC_FIELDS = [
  'temp_min_c',
  'temp_max_c',
  'humidity_min_pct',
  'humidity_max_pct',
  'wind_max_kmh',
] as const;

export function assertProfileGrounded(
  profile: AiPlantProfileDto,
  evidence: PlantEvidence,
): void {
  if (
    profile.scientific_name &&
    normalizePlantName(profile.scientific_name) !==
      normalizePlantName(evidence.scientific_name)
  ) {
    throw new BadRequestException({
      code: 'UNGROUNDED_FIELD',
      field: 'scientific_name',
    });
  }

  for (const field of NUMERIC_FIELDS) {
    const value = profile[field];
    if (value == null) continue;

    const expected =
      field === 'temp_min_c'
        ? (evidence.values.temp_min_c?.value ??
          evidence.values.temp_absolute_min_c?.value)
        : field === 'temp_max_c'
          ? (evidence.values.temp_max_c?.value ??
            evidence.values.temp_absolute_max_c?.value)
          : undefined;

    if (expected == null || expected !== value) {
      throw new BadRequestException({
        code: 'UNGROUNDED_FIELD',
        field,
        value,
      });
    }
  }

  if (profile.light_need != null) {
    const expected = evidence.values.light_need?.value;

    if (!expected || expected !== profile.light_need) {
      throw new BadRequestException({
        code: 'UNGROUNDED_FIELD',
        field: 'light_need',
        value: profile.light_need,
      });
    }
  }

  if (profile.suitable_months != null) {
    const expected = evidence.values.suitable_months?.value;

    if (!expected || !sameMonths(profile.suitable_months, expected)) {
      throw new BadRequestException({
        code: 'UNGROUNDED_FIELD',
        field: 'suitable_months',
        value: profile.suitable_months,
      });
    }
  }

  const allowedAliases = new Set(evidence.aliases.map(normalizePlantName));

  for (const alias of profile.aliases ?? []) {
    if (!allowedAliases.has(normalizePlantName(alias))) {
      throw new BadRequestException({
        code: 'UNGROUNDED_ALIAS',
        alias,
      });
    }
  }

  assertTextGrounded(profile.description, evidence, 'description');

  if (profile.soil_notes) {
    assertTextGrounded(profile.soil_notes, evidence, 'soil_notes');
  }
}

function assertTextGrounded(
  text: string,
  evidence: PlantEvidence,
  field: string,
): void {
  const allowed = new Set<string>();

  for (const item of Object.values(evidence.values)) {
    if (item && typeof item.value === 'number') {
      allowed.add(numberKey(item.value));
    }
  }

  for (const token of evidence.values.suitable_months?.value.match(/\d+/g) ??
    []) {
    allowed.add(numberKey(token));
  }

  for (const token of text.match(/\d+(?:[.,]\d+)?/g) ?? []) {
    if (!isAllowedNumber(token, allowed)) {
      throw new BadRequestException({
        code: 'UNGROUNDED_NUMBER',
        field,
        number: token,
      });
    }
  }
}

function isAllowedNumber(token: string, allowed: Set<string>): boolean {
  if (allowed.has(numberKey(token))) {
    return true;
  }

  if (/^\d{1,2},\d{1,2}$/.test(token)) {
    const [left, right] = token.split(',');
    return allowed.has(numberKey(left)) && allowed.has(numberKey(right));
  }

  return false;
}

function numberKey(value: number | string): string {
  const normalized =
    typeof value === 'number' ? String(value) : normalizeNumber(value);
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? String(parsed) : normalized;
}

function normalizeNumber(token: string): string {
  if (/^\d{1,3}(?:\.\d{3})+$/.test(token)) {
    return token.replace(/\./g, '');
  }
  return token.replace(',', '.');
}

function sameMonths(left: string, right: string): boolean {
  return monthKey(left) === monthKey(right);
}

function monthKey(value: string): string {
  return [
    ...new Set(
      value
        .split(',')
        .map((part) => Number(part.trim()))
        .filter(
          (month) => Number.isInteger(month) && month >= 1 && month <= 12,
        ),
    ),
  ]
    .sort((a, b) => a - b)
    .join(',');
}
