import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClaudePlantGenerator } from './claude-plant.generator.js';
import { GeminiPlantGenerator } from './gemini-plant.generator.js';
import { PLANT_PROFILE_GENERATOR } from './plant-profile.generator.js';
import { ClaudePestAdviceGenerator } from '../pests/advice/claude-pest-advice.generator.js';
import { PEST_ADVICE_GENERATOR } from '../pests/advice/pest-advice.generator.js';
import { GeminiPestAdviceGenerator } from '../pests/advice/gemini-pest-advice.generator.js';

@Module({
  providers: [
    GeminiPlantGenerator,
    ClaudePlantGenerator,
    GeminiPestAdviceGenerator,
    ClaudePestAdviceGenerator,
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
    {
      provide: PEST_ADVICE_GENERATOR,
      inject: [
        ConfigService,
        GeminiPestAdviceGenerator,
        ClaudePestAdviceGenerator,
      ],
      useFactory: (
        config: ConfigService,
        gemini: GeminiPestAdviceGenerator,
        claude: ClaudePestAdviceGenerator,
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
  exports: [PLANT_PROFILE_GENERATOR, PEST_ADVICE_GENERATOR],
})
export class AiModule {}
