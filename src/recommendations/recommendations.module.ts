import { Logger, Module } from '@nestjs/common';
import { CropsModule } from '../crops/crops.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { ClaudeNarrativeProvider } from './narrative/claude-narrative.provider.js';
import { NARRATIVE_PROVIDER } from './narrative/narrative.types.js';
import { TemplateNarrativeProvider } from './narrative/template-narrative.provider.js';
import { RecommendationsController } from './recommendations.controller.js';
import { RecommendationsService } from './recommendations.service.js';

/**
 * One narrator is active per process, chosen at boot from configuration:
 *
 *   ANTHROPIC_API_KEY + ANTHROPIC_MODEL set  → Claude
 *   either one missing                       → template
 *
 * This is why an empty key is not an error: the app must run, and the API must
 * answer, with no AI credentials at all. Requests never switch provider
 * mid-flight — except downward, when the active narrator throws and the service
 * falls back to the template.
 */
@Module({
  imports: [PrismaModule, WeatherModule, CropsModule],
  controllers: [RecommendationsController],
  providers: [
    RecommendationsService,
    TemplateNarrativeProvider,
    ClaudeNarrativeProvider,
    {
      provide: NARRATIVE_PROVIDER,
      inject: [TemplateNarrativeProvider, ClaudeNarrativeProvider],
      useFactory: (
        template: TemplateNarrativeProvider,
        claude: ClaudeNarrativeProvider,
      ) => {
        const logger = new Logger('NarrativeProvider');

        if (claude.configured) {
          logger.log('Narator aktif: Claude');
          return claude;
        }

        logger.log(
          'Narator aktif: template (ANTHROPIC_API_KEY / ANTHROPIC_MODEL belum diisi)',
        );
        return template;
      },
    },
  ],
})
export class RecommendationsModule {}
