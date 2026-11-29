import { Module } from '@nestjs/common';
import { GeminiPlantGenerator } from './gemini-plant.generator.js';
import { PLANT_PROFILE_GENERATOR } from './plant-profile.generator.js';
import { ConfigService } from '@nestjs/config';

@Module({
  providers: [
    GeminiPlantGenerator,
    {
      provide: PLANT_PROFILE_GENERATOR,
      inject: [ConfigService, GeminiPlantGenerator],
      useFactory: (config: ConfigService, gemini: GeminiPlantGenerator) => {
        const provider = config.get<string>('AI_PROVIDER', 'gemini');
        if (provider !== 'gemini') {
          throw new Error('AI provider not supported');
        }
        return gemini;
      },
    },
  ],
  exports: [PLANT_PROFILE_GENERATOR],
})
export class AiModule {}
