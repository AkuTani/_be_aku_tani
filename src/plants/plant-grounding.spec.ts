import { BadRequestException } from '@nestjs/common';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';
import {
  assertProfileGrounded,
  profileFromEvidence,
} from './plant-profile.from-evidence.js';

const evidence: PlantEvidence = {
  query: 'padi',
  grounding: 'FULL',
  scientific_name: 'Oryza sativa',
  family: 'Poaceae',
  aliases: ['oryza sativa', 'padi'],
  facts: [
    'Nama ilmiah: Oryza sativa.',
    'Suhu optimal: 20–30°C.',
    'Siklus tanam: 80–180 hari.',
  ],
  values: {
    temp_min_c: {
      value: 20,
      source: 'ECOCROP',
      field: 'TOPMN',
      url: 'https://ecocrop.fao.org',
    },
    temp_max_c: {
      value: 30,
      source: 'ECOCROP',
      field: 'TOPMX',
      url: 'https://ecocrop.fao.org',
    },
    cycle_days_min: {
      value: 80,
      source: 'ECOCROP',
      field: 'GMIN',
      url: 'https://ecocrop.fao.org',
    },
    cycle_days_max: {
      value: 180,
      source: 'ECOCROP',
      field: 'GMAX',
      url: 'https://ecocrop.fao.org',
    },
    light_need: {
      value: 'FULL_SUN',
      source: 'ECOCROP',
      field: 'LIOPMN',
      url: 'https://ecocrop.fao.org',
      derivation: 'very bright -> FULL_SUN',
    },
    suitable_months: {
      value: '1,4,10,11,12',
      source: 'CLAUDE_SEARCH',
      field: 'suitable_months',
      url: 'https://www.fao.org/giews/countrybrief/country.jsp?code=IDN',
      verified: false,
      confidence: 'HIGH',
      model: 'test-model',
      prompt_version: 'planting-months-v1',
    },
  },
  citations: [],
};

describe('plant grounding', () => {
  it('accepts a profile built from evidence', () => {
    expect(() =>
      assertProfileGrounded(profileFromEvidence(evidence), evidence),
    ).not.toThrow();
  });

  it('rejects a number that is not in evidence', () => {
    const profile = profileFromEvidence(evidence);
    profile.description = 'Padi dapat ditanam pada ketinggian 1.200 mdpl.';

    expect(() => assertProfileGrounded(profile, evidence)).toThrow(
      BadRequestException,
    );
  });

  it('rejects an unsourced numeric field', () => {
    const profile = profileFromEvidence(evidence);
    profile.temp_min_c = 18;

    expect(() => assertProfileGrounded(profile, evidence)).toThrow(
      BadRequestException,
    );
  });

  it('rejects light_need that is not in evidence', () => {
    const profile = profileFromEvidence(evidence);
    profile.light_need = 'SHADE';

    expect(() => assertProfileGrounded(profile, evidence)).toThrow(
      BadRequestException,
    );
  });

  it('rejects suitable_months that are not in evidence', () => {
    const profile = profileFromEvidence(evidence);
    profile.suitable_months = '1,2';

    expect(() => assertProfileGrounded(profile, evidence)).toThrow(
      BadRequestException,
    );
  });

  it('accepts the same months in a different order', () => {
    const profile = profileFromEvidence(evidence);
    profile.suitable_months = '12,11,10,4,1';

    expect(() => assertProfileGrounded(profile, evidence)).not.toThrow();
  });

  it('accepts equivalent decimal formatting', () => {
    const profile = profileFromEvidence(evidence);
    profile.description = 'Suhu optimal 20,0–30,0°C pada musim tanam.';

    expect(() => assertProfileGrounded(profile, evidence)).not.toThrow();
  });
});
