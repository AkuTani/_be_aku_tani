import { ConfigService } from '@nestjs/config';
import { GeneratedPlantProfile } from './plant-profile.generator.js';
import {
  AI_PLANT_PROFILE_SCHEMA,
  AiPlantProfileDto,
} from '../plants/dto/ai-plant-profile.dto.js';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  PLANT_PROFILE_PROMPT_VERSION,
  PLANT_PROFILE_SYSTEM,
  omittedGroundedFields,
  plantProfileInput,
} from './plant-profile.prompt.js';

@Injectable()
export class GeminiPlantGenerator {
  private readonly logger = new Logger(GeminiPlantGenerator.name);

  constructor(private readonly config: ConfigService) {}

  async generate(name: string): Promise<GeneratedPlantProfile> {
    const apiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    const modelId = this.config.getOrThrow<string>('GEMINI_MODEL');
    const promptVersion = this.config.get<string>(
      'AI_PROMPT_VERSION',
      PLANT_PROFILE_PROMPT_VERSION,
    );

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: modelId,
          store: false,
          system_instruction: PLANT_PROFILE_SYSTEM,
          input: plantProfileInput(name),
          tools: [{ type: 'google_search' }],
          generation_config: { max_output_tokens: 4096 },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: AI_PLANT_PROFILE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(120_000),
      },
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new BadGatewayException(
        `Failed to generate plant profile: ${detail}`,
      );
    }

    const body: unknown = await response.json();
    if (!geminiSearched(body)) {
      this.logger.warn('Gemini plant profile was not grounded with search');
      throw new BadGatewayException(
        'Gemini did not search before filling the plant profile',
      );
    }

    const dto = plainToInstance(
      AiPlantProfileDto,
      JSON.parse(extractOutputText(body)),
    );

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    if (errors.length > 0) {
      throw new BadRequestException('Plant profile from Gemini is invalid');
    }

    const omitted = omittedGroundedFields(dto);
    if (omitted.length > 0) {
      this.logger.warn(`Gemini omitted ungrounded fields: ${omitted.join(', ')}`);
    }

    return { profile: dto, modelId, promptVersion };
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
    throw new BadGatewayException('Gemini tidak menyelesaikan profil tanaman');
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

function geminiSearched(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const steps = (body as { steps?: Array<{ type?: string }> }).steps ?? [];
  return steps.some((step) => /search|ground|tool/i.test(step.type ?? ''));
}
