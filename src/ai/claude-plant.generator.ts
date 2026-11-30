import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeneratedPlantProfile } from './plant-profile.generator.js';
import {
  AI_PLANT_PROFILE_SCHEMA,
  AiPlantProfileDto,
} from '../plants/dto/ai-plant-profile.dto.js';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  PLANT_PROFILE_PROMPT_VERSION,
  PLANT_PROFILE_SYSTEM,
  omittedGroundedFields,
  plantProfileInput,
} from './plant-profile.prompt.js';

type ClaudeMessage = {
  role: string;
  content: unknown;
};

type ClaudeBody = {
  stop_reason?: string;
  content?: Array<{ type?: string; text?: string }>;
  usage?: {
    server_tool_use?: {
      web_search_requests?: number;
    };
  };
};

@Injectable()
export class ClaudePlantGenerator {
  private readonly logger = new Logger(ClaudePlantGenerator.name);

  constructor(private readonly config: ConfigService) {}

  async generate(name: string): Promise<GeneratedPlantProfile> {
    const apiKey = this.config.getOrThrow<string>('ANTHROPIC_API_KEY');
    const modelId = this.config.getOrThrow<string>('ANTHROPIC_MODEL');
    const promptVersion = this.config.get<string>(
      'AI_PROMPT_VERSION',
      PLANT_PROFILE_PROMPT_VERSION,
    );
    const messages: ClaudeMessage[] = [
      { role: 'user', content: plantProfileInput(name) },
    ];

    let body: ClaudeBody | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2026-10-21',
        },
        body: JSON.stringify({
          model: modelId,
          max_tokens: 4096,
          system: PLANT_PROFILE_SYSTEM,
          messages,
          tools: [
            {
              type: 'web_search_20250305',
              name: 'web_search',
              max_uses: 5,
              user_location: {
                type: 'approximate',
                country: 'ID',
                timezone: 'Asia/Jakarta',
              },
            },
          ],
          output_config: {
            format: {
              type: 'json_schema',
              schema: AI_PLANT_PROFILE_SCHEMA,
            },
          },
        }),
        signal: AbortSignal.timeout(120_000),
      });

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new BadGatewayException(
          `Failed to generate plant profile: ${detail}`,
        );
      }

      body = (await response.json()) as ClaudeBody;
      this.logger.log(
        `Claude plant profile stop_reason=${body.stop_reason ?? 'missing'} searches=${body.usage?.server_tool_use?.web_search_requests ?? 0}`,
      );
      if (body.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: body.content });
        continue;
      }
      break;
    }

    if (!body || body.stop_reason !== 'end_turn') {
      throw new BadGatewayException('Claude did not finish the plant profile');
    }
    if (!claudeSearched(body)) {
      throw new BadGatewayException(
        'Claude did not search before filling the plant profile',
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
      throw new BadRequestException('Plant profile from Claude is invalid');
    }

    const omitted = omittedGroundedFields(dto);
    if (omitted.length > 0) {
      this.logger.warn(`Claude omitted ungrounded fields: ${omitted.join(', ')}`);
    }

    return { profile: dto, modelId, promptVersion };
  }
}

function claudeSearched(body: ClaudeBody): boolean {
  const searches = body.usage?.server_tool_use?.web_search_requests ?? 0;
  const usedTool = (body.content ?? []).some(
    (part) =>
      part.type === 'server_tool_use' || part.type === 'web_search_tool_result',
  );
  return searches > 0 || usedTool;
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
