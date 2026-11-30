import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  PLANT_PHOTO_CHOICE_SCHEMA,
  PlantPhotoChoiceDto,
} from './dto/plant-photo-choice.dto.js';

type Candidate = {
  url: string;
  mime: string;
  data: string;
};

const ALLOWED_HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org']);

@Injectable()
export class PlantPhotoFinder {
  private readonly logger = new Logger(PlantPhotoFinder.name);

  constructor(private readonly config: ConfigService) {}

  async find(
    scientificName?: string | null,
    commonName?: string,
  ): Promise<string | null> {
    const query = scientificName?.trim() || commonName?.trim();
    if (!query) {
      return null;
    }

    const candidates = await this.search(query);
    if (candidates.length === 0) {
      this.logger.warn(`No filtered plant photos for "${query}"`);
      return null;
    }

    let index: number | null = null;
    try {
      index = await this.choose(query, commonName ?? query, candidates);
    } catch (error) {
      this.logger.warn(`Photo choice failed: ${String(error)}`);
    }

    const chosen =
      index !== null && index >= 0 && index < candidates.length ? index : 0;
    if (chosen !== index) {
      this.logger.warn(
        `Photo choice unusable index=${String(index)}; using first filtered candidate`,
      );
    } else {
      this.logger.log(`Photo choice index=${chosen}`);
    }
    return candidates[chosen].url;
  }

  private async search(query: string): Promise<Candidate[]> {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('format', 'json');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', `filetype:bitmap ${query}`);
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrlimit', '4');
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|mime|size');
    url.searchParams.set('iiurlwidth', '480');

    const response = await fetch(url, {
      headers: { 'user-agent': 'AkuTani/1.0 (plant catalog)' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      return [];
    }

    const body = (await response.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            imageinfo?: Array<{
              thumburl?: string;
              mime?: string;
              size?: number;
            }>;
          }
        >;
      };
    };

    const candidates: Candidate[] = [];
    for (const page of Object.values(body.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl || !info.mime?.startsWith('image/')) {
        continue;
      }
      if (!this.isAllowed(info.thumburl) || (info.size ?? 0) > 8_000_000) {
        continue;
      }
      const data = await this.download(info.thumburl);
      if (data) {
        candidates.push({ url: info.thumburl, mime: info.mime, data });
      }
    }
    return candidates;
  }

  private async choose(
    scientificName: string,
    commonName: string,
    candidates: Candidate[],
  ): Promise<number | null> {
    const provider = this.config.get<string>('AI_PROVIDER', 'gemini');
    const text = await (provider === 'claude'
      ? this.askClaude(scientificName, commonName, candidates)
      : this.askGemini(scientificName, commonName, candidates));
    if (!text) {
      return null;
    }

    const dto = plainToInstance(PlantPhotoChoiceDto, JSON.parse(text));
    const errors = await validate(dto);
    if (errors.length > 0 || dto.index >= candidates.length) {
      this.logger.warn(
        `Photo choice invalid index=${String(dto.index)} errors=${errors.length}`,
      );
      return null;
    }
    this.logger.log(`Photo choice model index=${dto.index}`);
    return dto.index;
  }

  private async askGemini(
    scientificName: string,
    commonName: string,
    candidates: Candidate[],
  ): Promise<string | null> {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.config.getOrThrow<string>('GEMINI_API_KEY'),
        },
        body: JSON.stringify({
          model: this.config.getOrThrow<string>('GEMINI_MODEL'),
          store: false,
          system_instruction:
            'Pick the clearest photograph of the living plant. Return -1 only if none of the images show a plant.',
          input: [
            {
              type: 'text',
              text: this.prompt(scientificName, commonName, candidates.length),
            },
            ...candidates.map((candidate) => ({
              type: 'image',
              mime_type: candidate.mime,
              data: candidate.data,
            })),
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PLANT_PHOTO_CHOICE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      this.logger.warn(
        `Gemini photo choice failed status=${response.status} body=${detail}`,
      );
      return null;
    }
    const body: unknown = await response.json();
    const status =
      body && typeof body === 'object' && 'status' in body
        ? String(body.status)
        : 'missing';
    this.logger.log(`Gemini photo choice status=${status}`);
    if (status !== 'completed' && status !== 'missing') {
      this.logger.warn(`Gemini photo choice incomplete status=${status}`);
      return null;
    }
    return this.geminiText(body);
  }

  private async askClaude(
    scientificName: string,
    commonName: string,
    candidates: Candidate[],
  ): Promise<string | null> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.config.getOrThrow<string>('ANTHROPIC_API_KEY'),
        'anthropic-version': '2026-10-21',
      },
      body: JSON.stringify({
        model: this.config.getOrThrow<string>('ANTHROPIC_MODEL'),
        max_tokens: 1024,
        system:
          'Pick the clearest photograph of the living plant. Return -1 only if none of the images show a plant.',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: this.prompt(
                  scientificName,
                  commonName,
                  candidates.length,
                ),
              },
              ...candidates.map((candidate) => ({
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: candidate.mime,
                  data: candidate.data,
                },
              })),
            ],
          },
        ],
        output_config: {
          format: { type: 'json_schema', schema: PLANT_PHOTO_CHOICE_SCHEMA },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      this.logger.warn(
        `Claude photo choice failed status=${response.status} body=${detail}`,
      );
      return null;
    }
    const body = (await response.json()) as {
      stop_reason?: string;
      content?: Array<{ type?: string; text?: string }>;
    };
    this.logger.log(
      `Claude photo choice status=ok stop_reason=${body.stop_reason ?? 'missing'}`,
    );
    if (body.stop_reason !== 'end_turn') {
      this.logger.warn(
        `Claude photo choice incomplete stop_reason=${body.stop_reason ?? 'missing'}`,
      );
      return null;
    }
    const text = body.content?.find((part) => part.type === 'text')?.text;
    if (!text) {
      this.logger.warn('Claude photo choice returned no text');
      return null;
    }
    return text;
  }

  private prompt(
    scientificName: string,
    commonName: string,
    count: number,
  ): string {
    return [
      `Plant: ${commonName}`,
      `Scientific name: ${scientificName}`,
      `There are ${count} images, in order, index 0 to ${count - 1}.`,
      'Pick the clearest photograph of the living plant.',
      'Return -1 only if none of the images show a plant.',
    ].join('\n');
  }

  private async download(url: string): Promise<string | null> {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'AkuTani/1.0 (plant catalog)' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        return null;
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0 || bytes.length > 1_500_000) {
        return null;
      }
      return bytes.toString('base64');
    } catch {
      return null;
    }
  }

  private isAllowed(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && ALLOWED_HOSTS.has(url.hostname);
    } catch {
      return false;
    }
  }

  private geminiText(body: unknown): string | null {
    const record = body as {
      steps?: Array<{
        type?: string;
        content?: Array<{ type?: string; text?: string }>;
      }>;
    };
    return (
      (record.steps ?? [])
        .filter((step) => step.type === 'model_output')
        .flatMap((step) => step.content ?? [])
        .find((part) => part.type === 'text' && part.text)?.text ?? null
    );
  }
}
