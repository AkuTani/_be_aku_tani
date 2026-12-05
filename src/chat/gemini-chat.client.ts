import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extractOutputText } from '../ai/gemini-response.js';
import { CHAT_SYSTEM } from './chat.prompt.js';

@Injectable()
export class GeminiChatClient {
  private readonly logger = new Logger(GeminiChatClient.name);

  constructor(private readonly config: ConfigService) {}

  async reply(input: string): Promise<string> {
    const apiKey = this.config.getOrThrow<string>('GEMINI_API_KEY');
    const modelId = this.config.getOrThrow<string>('GEMINI_MODEL');

    let response: Response;

    try {
      response = await fetch(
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
            system_instruction: CHAT_SYSTEM,
            input,
            generation_config: {
              max_output_tokens: 700,
            },
          }),
          signal: AbortSignal.timeout(60_000),
        },
      );
    } catch {
      this.logger.error('Gemini chat request failed');
      throw new BadGatewayException(
        'Asisten AI sedang tidak dapat dihubungi. Coba lagi.',
      );
    }

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      this.logger.error(`Gemini chat failed: ${response.status} ${detail}`);

      throw new BadGatewayException(
        'Asisten AI sedang tidak tersedia. Coba lagi sebentar lagi.',
      );
    }

    let body: unknown;

    try {
      body = await response.json();
    } catch {
      throw new BadGatewayException('Respons Gemini tidak valid.');
    }

    return extractOutputText(body);
  }
}