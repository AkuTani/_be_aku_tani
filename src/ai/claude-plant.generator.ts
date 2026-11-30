import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeneratedPlantProfile } from './plant-profile.generator.js';
import {
  AI_PLANT_PROFILE_SCHEMA,
  AiPlantProfileDto,
} from '../plants/dto/ai-plant-profile.dto.js';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';

@Injectable()
export class ClaudePlantGenerator {
  constructor(private readonly config: ConfigService) {}

  async generate(name: string): Promise<GeneratedPlantProfile> {
    const apiKey = this.config.getOrThrow<string>('ANTHROPIC_API_KEY');
    const modelId = this.config.getOrThrow<string>('ANTHROPIC_MODEL');
    const promptVersion = this.config.getOrThrow<string>(
      'AI_PROMPT_VERSION',
      'plant-profile-v1',
    );

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 2048,
        system:
          'You are populating a plant profile for an Indonesian agricultural database. Provide only JSON output, in accordance with the schema.',
        messages: [
          {
            role: 'user',
            content: [
              `Plant name: ${name}`,
              'Do not change the names of the plants.',
              'Use Indonesian climate, not a temperature climate.',
              'Temperature in Celsius. Humidity in percent. wind_max_kmh in km/h.',
              'rain_tolerance is the maximum amount of rain that is tolerated.',
              'suitable_months consists of month numbers (1–12) separated by commas; for example: 11,12,1,2.',
              'Write description and soil_notes in Indonesian.',
              'Leave scientific_name or soil_notes as an empty string if uncertain.',
            ].join('\n'),
          },
        ],
        output_config: {
          format: {
            type: 'json_schema',
            schema: AI_PLANT_PROFILE_SCHEMA,
          },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });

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
      throw new BadRequestException('Plant profile from Claude is invalid');
    }
    return { profile: dto, modelId, promptVersion };
  }
}

function extractOutputText(body: unknown): string {
  if (!body || typeof body !== 'object') {
    throw new BadGatewayException('Claude response is empty');
  }
  const record = body as {
    stop_reason?: string;
    content?: Array<{ type?: string; text?: string }>;
  };
  if (record.stop_reason && record.stop_reason !== 'end_turn') {
    throw new BadGatewayException('Claude did not finish the plant profile');
  }
  const text = record.content?.find(
    (part) => part.type === 'text' && part.text,
  )?.text;
  if (!text) {
    throw new BadGatewayException('Claude did not return text');
  }
  return text;
}
