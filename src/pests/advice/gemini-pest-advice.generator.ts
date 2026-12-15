import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extractOutputText } from '../../ai/gemini-response.js';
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

@Injectable()
export class GeminiPestAdviceGenerator implements PestAdviceGenerator {
  constructor(private readonly config: ConfigService) {}

  async generate(input: PestAdviceInput): Promise<GeneratedPestAdvice> {
    const modelId = this.config.getOrThrow<string>('GEMINI_MODEL');
    const promptVersion = this.config.get<string>(
      'PEST_ADVICE_PROMPT_VERSION',
      PEST_ADVICE_PROMPT_VERSION,
    );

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
          system_instruction: PEST_ADVICE_SYSTEM,
          input: pestAdviceInput(input),
          generation_config: { max_output_tokens: 2048 },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PEST_ADVICE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new BadGatewayException(
        `Failed to generate pest advice: ${detail}`,
      );
    }

    const text = extractOutputText(await response.json());
    const output = await parsePestAdviceOutput(text);

    return { output, provider: 'gemini', modelId, promptVersion };
  }
}
