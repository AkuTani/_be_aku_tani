import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { profileFromEvidence } from '../plants/plant-profile.from-evidence.js';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';
import { PlantDescriptionDto } from './dto/plant-description.dto.js';
import {
  GeneratedPlantProfile,
  PlantProfileGenerator,
} from './plant-profile.generator.js';
import {
  PLANT_DESCRIPTION_SCHEMA,
  PLANT_DESCRIPTION_SYSTEM,
  PLANT_PROFILE_PROMPT_VERSION,
  omittedGroundedFields,
  plantDescriptionInput,
} from './plant-profile.prompt.js';

type ClaudeBody = {
  stop_reason?: string;
  content?: Array<{ type?: string; text?: string }>;
};

@Injectable()
export class ClaudePlantGenerator implements PlantProfileGenerator {
  private readonly logger = new Logger(ClaudePlantGenerator.name);

  constructor(private readonly config: ConfigService) {}

  async generate(evidence: PlantEvidence): Promise<GeneratedPlantProfile> {
    const modelId = this.config.getOrThrow<string>('ANTHROPIC_MODEL');
    const promptVersion = this.config.get<string>(
      'AI_PROMPT_VERSION',
      PLANT_PROFILE_PROMPT_VERSION,
    );

    const profile = profileFromEvidence(evidence);

    if (evidence.grounding === 'TAXONOMY_ONLY') {
      return { profile, modelId: 'none', promptVersion };
    }

    profile.description = await this.writeDescription(evidence, modelId);

    const omitted = omittedGroundedFields(profile);
    if (omitted.length > 0) {
      this.logger.log(
        `Profile has no grounded value for: ${omitted.join(', ')}`,
      );
    }

    return { profile, modelId, promptVersion };
  }

  private async writeDescription(
    evidence: PlantEvidence,
    modelId: string,
  ): Promise<string> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.config.getOrThrow<string>('ANTHROPIC_API_KEY'),
        'anthropic-version': '2026-10-21',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 1024,
        system: PLANT_DESCRIPTION_SYSTEM,
        messages: [
          {
            role: 'user',
            content: plantDescriptionInput(evidence),
          },
        ],
        output_config: {
          format: {
            type: 'json_schema',
            schema: PLANT_DESCRIPTION_SCHEMA,
          },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new BadGatewayException(
        `Failed to generate plant description: ${detail}`,
      );
    }

    const body = (await response.json()) as ClaudeBody;

    this.logger.log(
      `Claude description stop_reason=${body.stop_reason ?? 'missing'}`,
    );

    if (body.stop_reason !== 'end_turn') {
      throw new BadGatewayException(
        'Claude did not finish the plant description',
      );
    }

    const dto = plainToInstance(
      PlantDescriptionDto,
      JSON.parse(extractOutputText(body)),
    );

    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException('Plant description from Claude is invalid');
    }

    return dto.description.trim();
  }
}

function extractOutputText(body: ClaudeBody): string {
  const text = body.content?.find(
    (part) => part.type === 'text' && part.text,
  )?.text;

  if (!text) {
    throw new BadGatewayException('Claude did not return text');
  }

  return text;
}
