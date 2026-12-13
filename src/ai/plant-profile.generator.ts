import { PlantEvidence } from '../plant-sources/plant-source.types.js';
import { AiPlantProfileDto } from '../plants/dto/ai-plant-profile.dto.js';

export const PLANT_PROFILE_GENERATOR = Symbol('PLANT_PROFILE_GENERATOR');

export type GeneratedPlantProfile = {
  profile: AiPlantProfileDto;
  modelId: string;
  promptVersion: string;
};

export interface PlantProfileGenerator {
  generate(evidence: PlantEvidence): Promise<GeneratedPlantProfile>;
}
