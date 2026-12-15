import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PestAdviceOutputDto } from './dto/pest-advice-output.dto.js';

export async function parsePestAdviceOutput(
  text: string,
): Promise<PestAdviceOutputDto> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BadRequestException('Pest advice output is not valid JSON');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new BadRequestException('Pest advice output must be a JSON object');
  }

  const dto = plainToInstance(PestAdviceOutputDto, parsed);
  const errors = await validate(dto);
  if (errors.length > 0) {
    throw new BadRequestException('Pest advice output is invalid');
  }
  return dto;
}
