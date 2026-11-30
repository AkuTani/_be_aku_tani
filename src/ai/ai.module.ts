import { Module } from '@nestjs/common';
import { GeminiPlantGenerator } from './gemini-plant.generator.js';
import { PLANT_PROFILE_GENERATOR } from './plant-profile.generator.js';
import { ConfigService } from '@nestjs/config';
import { ClaudePlantGenerator } from './claude-plant.generator.js';

@Module({
  providers: [
    GeminiPlantGenerator,
    ClaudePlantGenerator,
    {
      provide: PLANT_PROFILE_GENERATOR,
      inject: [ConfigService, GeminiPlantGenerator, ClaudePlantGenerator],
      useFactory: (
        config: ConfigService,
        gemini: GeminiPlantGenerator,
        claude: ClaudePlantGenerator,
      ) => {
        const provider = config.get<string>('AI_PROVIDER', 'gemini');

        if (provider === 'gemini') {
          return gemini;
        }

        if (provider === 'claude') {
          return claude;
        }
        throw new Error('AI provider not supported');
      },
    },
  ],
  exports: [PLANT_PROFILE_GENERATOR],
})
export class AiModule {}
