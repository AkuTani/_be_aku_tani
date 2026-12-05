import { BadGatewayException } from '@nestjs/common';

type InteractionStep = {
  type?: string;
  content?: Array<{ type?: string; text?: string }>;
};

type InteractionBody = {
  status?: string;
  steps?: InteractionStep[];
};

export function extractOutputText(body: unknown): string {
  if (!body || typeof body !== 'object') {
    throw new BadGatewayException('Respons Gemini kosong');
  }

  const record = body as InteractionBody;

  if (record.status && record.status !== 'completed') {
    throw new BadGatewayException('Gemini tidak menyelesaikan permintaan');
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

export function geminiSearched(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }

  const steps = (body as InteractionBody).steps ?? [];
  return steps.some((step) => /search|ground|tool/i.test(step.type ?? ''));
}