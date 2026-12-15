import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parsePestAdviceOutput } from './pest-advice.parser.js';
import {
  PEST_ADVICE_PROMPT_VERSION,
  PEST_ADVICE_SCHEMA,
  PEST_ADVICE_SYSTEM,
  pestAdviceInput,
} from './pest-advice.prompt.js';
import type {
  GeneratedPestAdvice,
  PestAdviceGenerator,
} from './pest-advice.generator.js';
import type { PestAdviceInput } from './pest-advice.types.js';

type ClaudeBody = {
  stop_reason?: string;
  content?: Array<{ type?: string; text?: string }>;
};

@Injectable()
export class ClaudePestAdviceGenerator implements PestAdviceGenerator {
  private readonly logger = new Logger(ClaudePestAdviceGenerator.name);

  constructor(private readonly config: ConfigService) {}

  async generate(input: PestAdviceInput): Promise<GeneratedPestAdvice> {
    const modelId = this.config.getOrThrow<string>('ANTHROPIC_MODEL');
    const promptVersion = this.config.get<string>(
      'PEST_ADVICE_PROMPT_VERSION',
      PEST_ADVICE_PROMPT_VERSION,
    );

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.config.getOrThrow<string>('ANTHROPIC_API_KEY'),
        'anthropic-version': '2026-10-21',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 2048,
        system: PEST_ADVICE_SYSTEM,
        messages: [
          {
            role: 'user',
            content: pestAdviceInput(input),
          },
        ],
        output_config: {
          format: {
            type: 'json_schema',
            schema: PEST_ADVICE_SCHEMA,
          },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new BadGatewayException(
        `Failed to generate pest advice: ${detail}`,
      );
    }

    const body = (await response.json()) as ClaudeBody;
    this.logger.log(
      `Claude pest advice stop_reason=${body.stop_reason ?? 'missing'}`,
    );

    if (body.stop_reason !== 'end_turn') {
      throw new BadGatewayException('Claude did not finish the pest advice');
    }

    const text = body.content?.find(
      (part) => part.type === 'text' && part.text,
    )?.text;

    if (!text) {
      throw new BadGatewayException('Claude did not return text');
    }

    const output = await parsePestAdviceOutput(text);
    return { output, provider: 'claude', modelId, promptVersion };
  }
}
