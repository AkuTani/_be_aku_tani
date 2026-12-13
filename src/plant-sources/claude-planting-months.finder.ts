import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  validate,
} from 'class-validator';

export enum PlantingMonthsConfidence {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export type FoundPlantingMonths = {
  months: string;
  source_url: string;
  source_title: string;
  confidence: PlantingMonthsConfidence;
  model: string;
  prompt_version: string;
};

class PlantingMonthsResultDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:[1-9]|1[0-2])(?:,(?:[1-9]|1[0-2]))*$/)
  suitable_months: string;

  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  source_url: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  source_title: string;

  @IsEnum(PlantingMonthsConfidence)
  confidence: PlantingMonthsConfidence;
}

type ClaudeBody = {
  stop_reason?: string;
  content?: Array<{ type?: string; text?: string }>;
  usage?: {
    server_tool_use?: {
      web_search_requests?: number;
    };
  };
};

type ClaudeMessage = {
  role: string;
  content: unknown;
};

const PROMPT_VERSION = 'planting-months-v1';

const SYSTEM = [
  'You find recommended planting months for a crop in Indonesia.',
  'Use web search results only. Do not use memory.',
  'Only use sources from pertanian.go.id or fao.org.',
  'Return suitable_months as comma-separated month numbers 1-12, for example "10,11,12,1,2,3".',
  'If no reliable source is found, return empty strings and LOW confidence.',
].join(' ');

const RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    suitable_months: { type: 'string' },
    source_url: { type: 'string' },
    source_title: { type: 'string' },
    confidence: {
      type: 'string',
      enum: [
        PlantingMonthsConfidence.HIGH,
        PlantingMonthsConfidence.MEDIUM,
        PlantingMonthsConfidence.LOW,
      ],
    },
  },
  required: ['suitable_months', 'source_url', 'source_title', 'confidence'],
} as const;

const ALLOWED_SOURCE_HOSTS = ['pertanian.go.id', 'fao.org'];

@Injectable()
export class ClaudePlantingMonthsFinder {
  private readonly logger = new Logger(ClaudePlantingMonthsFinder.name);
  private readonly cache = new Map<string, FoundPlantingMonths>();

  constructor(private readonly config: ConfigService) {}

  async find(scientificName: string): Promise<FoundPlantingMonths | null> {
    if (!this.enabled) {
      return null;
    }

    const cacheKey = scientificName.trim().toLowerCase();
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const apiKey = this.config.get<string>('ANTHROPIC_API_KEY');
    const model = this.config.get<string>('ANTHROPIC_MODEL');

    if (!apiKey || !model) {
      return null;
    }

    try {
      const result = await this.request(scientificName, apiKey, model);
      if (result) {
        this.cache.set(cacheKey, result);
      }
      return result;
    } catch (error) {
      this.logger.warn(
        `Claude planting months failed for ${scientificName}: ${String(error)}`,
      );
      return null;
    }
  }

  private get enabled(): boolean {
    return (
      this.config.get<string>('PLANT_SOURCE_CLAUDE_MONTHS_ENABLED', 'true') !==
      'false'
    );
  }

  private async request(
    scientificName: string,
    apiKey: string,
    model: string,
  ): Promise<FoundPlantingMonths | null> {
    const messages: ClaudeMessage[] = [
      {
        role: 'user',
        content: [
          `Crop scientific name: ${scientificName}`,
          'Find the recommended planting months in Indonesia.',
        ].join('\n'),
      },
    ];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2026-10-21',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: SYSTEM,
          messages,
          tools: [
            {
              type: 'web_search_20250305',
              name: 'web_search',
              max_uses: 4,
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
              schema: RESULT_SCHEMA,
            },
          },
        }),
        signal: AbortSignal.timeout(90_000),
      });

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new Error(`Anthropic ${response.status}: ${detail}`);
      }

      const body = (await response.json()) as ClaudeBody;

      if (body.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: body.content });
        continue;
      }

      if (body.stop_reason !== 'end_turn' || !searched(body)) {
        return null;
      }

      return this.parse(body, model);
    }

    return null;
  }

  private async parse(
    body: ClaudeBody,
    model: string,
  ): Promise<FoundPlantingMonths | null> {
    const raw = JSON.parse(extractText(body)) as Record<string, unknown>;

    const dto = plainToInstance(PlantingMonthsResultDto, {
      suitable_months:
        typeof raw.suitable_months === 'string'
          ? raw.suitable_months.replace(/\s+/g, '')
          : '',
      source_url:
        typeof raw.source_url === 'string' ? raw.source_url.trim() : '',
      source_title:
        typeof raw.source_title === 'string' ? raw.source_title.trim() : '',
      confidence:
        typeof raw.confidence === 'string'
          ? raw.confidence.toUpperCase()
          : PlantingMonthsConfidence.LOW,
    });

    const errors = await validate(dto);

    if (errors.length > 0 || !allowedSource(dto.source_url)) {
      return null;
    }

    return {
      months: dto.suitable_months,
      source_url: dto.source_url,
      source_title: dto.source_title,
      confidence: dto.confidence,
      model,
      prompt_version: PROMPT_VERSION,
    };
  }
}

function searched(body: ClaudeBody): boolean {
  const searches = body.usage?.server_tool_use?.web_search_requests ?? 0;
  const usedTool = (body.content ?? []).some(
    (part) =>
      part.type === 'server_tool_use' || part.type === 'web_search_tool_result',
  );

  return searches > 0 || usedTool;
}

function extractText(body: ClaudeBody): string {
  const text = body.content?.find(
    (part) => part.type === 'text' && part.text,
  )?.text;

  if (!text) {
    throw new Error('Anthropic did not return text');
  }

  return text;
}

function allowedSource(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      ALLOWED_SOURCE_HOSTS.some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      )
    );
  } catch {
    return false;
  }
}
