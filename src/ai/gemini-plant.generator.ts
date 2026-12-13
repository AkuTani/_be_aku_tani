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

@Injectable()
export class GeminiPlantGenerator implements PlantProfileGenerator {
  private readonly logger = new Logger(GeminiPlantGenerator.name);

  constructor(private readonly config: ConfigService) {}

  async generate(evidence: PlantEvidence): Promise<GeneratedPlantProfile> {
    const modelId = this.config.getOrThrow<string>('GEMINI_MODEL');
    const promptVersion = this.config.get<string>(
      'AI_PROMPT_VERSION',
      PLANT_PROFILE_PROMPT_VERSION,
    );

    const profile = profileFromEvidence(evidence);

    if (evidence.grounding === 'TAXONOMY_ONLY') {
      return { profile, modelId: 'none', promptVersion };
    }

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.config.getOrThrow<string>('GEMINI_API_KEY'),
        },
        body: JSON.stringify({
          model: modelId,
          store: false,
          system_instruction: PLANT_DESCRIPTION_SYSTEM,
          input: plantDescriptionInput(evidence),
          generation_config: { max_output_tokens: 1024 },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PLANT_DESCRIPTION_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new BadGatewayException(
        `Failed to generate plant description: ${detail}`,
      );
    }

    const dto = plainToInstance(
      PlantDescriptionDto,
      JSON.parse(extractOutputText(await response.json())),
    );

    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException('Plant description from Gemini is invalid');
    }

    profile.description = dto.description.trim();

    const omitted = omittedGroundedFields(profile);
    if (omitted.length > 0) {
      this.logger.log(
        `Profile has no grounded value for: ${omitted.join(', ')}`,
      );
    }

    return { profile, modelId, promptVersion };
  }
}

function extractOutputText(body: unknown): string {
  if (!body || typeof body !== 'object') {
    throw new BadGatewayException('Respons Gemini kosong');
  }

  const record = body as {
    status?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (record.status && record.status !== 'completed') {
    throw new BadGatewayException(
      'Gemini tidak menyelesaikan deskripsi tanaman',
    );
  }

  const text = (record.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .find((part) => part.type === 'text' && part.text)?.text;

  if (!text) {
    throw new BadGatewayException('Gemini tidak mengembalikan teks');
  }

  return text;
}
