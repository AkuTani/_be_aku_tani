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
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

@Injectable()
export class GeminiPlantGenerator {
  constructor(private readonly config: ConfigService) {}

  async generate(name: string): Promise<GeneratedPlantProfile> {
    const apiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    const modelId = this.config.getOrThrow<string>('GEMINI_MODEL');
    const promptVersion = this.config.get<string>(
      'AI_PROMPT_VERSION',
      'plant-profile-v1',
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
          system_instruction:
            'You are populating a plant profile for an Indonesian agricultural database. Provide only JSON output, in accordance with the schema.',
          input: [
            `Plant name: ${name}`,
            'Do not change the names of the plants.',
            'Use Indonesian climate, not a temperature climate.',
            'Temperature in Celsius. Humidity in percent. wind_max_kmh in km/h.',
            'rain_tolerance is the maximum amount of rain that is tolerated.',
            'suitable_months consists of month numbers (1–12) separated by commas; for example: 11,12,1,2.',
            'Write description and soil_notes in Indonesian.',
            'Leave scientific_name or soil_notes as an empty string if uncertain.',
          ].join('\n'),
          generation_config: { max_output_tokens: 2048 },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: AI_PLANT_PROFILE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );

    if (!response.ok) {
      throw new BadGatewayException('Failed to generate plant profile');
    }

    const dto = plainToInstance(
      AiPlantProfileDto,
      JSON.parse(extractOutputText(await response.json())),
    );

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    if (errors.length > 0) {
      throw new BadRequestException('Plant profile from Gemini is invalid');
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
