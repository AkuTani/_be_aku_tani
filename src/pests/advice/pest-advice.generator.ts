import type { PestAdviceOutputDto } from './dto/pest-advice-output.dto.js';
import type { PestAdviceInput } from './pest-advice.types.js';

export const PEST_ADVICE_GENERATOR = Symbol('PEST_ADVICE_GENERATOR');

export interface GeneratedPestAdvice {
  output: PestAdviceOutputDto;
  provider: 'gemini' | 'claude';
  modelId: string;
  promptVersion: string;
}

export interface PestAdviceGenerator {
  generate(input: PestAdviceInput): Promise<GeneratedPestAdvice>;
}
