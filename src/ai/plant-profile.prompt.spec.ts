import { AiPlantProfileDto } from '../plants/dto/ai-plant-profile.dto.js';
import { omittedGroundedFields } from './plant-profile.prompt.js';

describe('omittedGroundedFields', () => {
  it('lists comparison fields the model left empty', () => {
    const profile = {
      aliases: ['terong'],
      description: 'Tanaman sayuran.',
      temp_min_c: 20,
      temp_max_c: 32,
    } as AiPlantProfileDto;

    expect(omittedGroundedFields(profile)).toEqual(
      expect.arrayContaining(['wind_max_kmh', 'water_need']),
    );
  });
});