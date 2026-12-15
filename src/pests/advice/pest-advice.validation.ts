import { BadRequestException } from '@nestjs/common';
import type { PestAdviceOutputDto } from './dto/pest-advice-output.dto.js';
import type {
  PestCatalogSnapshot,
  PestDetectionSummary,
} from './pest-advice.types.js';

const NUMBER_PATTERN = /\d+(?:[.,]\d+)?/g;

function normalizeNumber(token: string): string {
  const parsed = Number(token.replace(',', '.'));
  return Number.isFinite(parsed) ? String(parsed) : token;
}

function addNumbers(target: Set<string>, value: unknown): void {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  for (const token of text.match(NUMBER_PATTERN) ?? []) {
    target.add(normalizeNumber(token));
  }
}

function assertNumbersGrounded(
  text: string,
  allowed: Set<string>,
  field: string,
): void {
  for (const token of text.match(NUMBER_PATTERN) ?? []) {
    if (!allowed.has(normalizeNumber(token))) {
      throw new BadRequestException({
        code: 'UNGROUNDED_PEST_ADVICE',
        field,
        value: token,
      });
    }
  }
}

export function assertPestAdviceGrounded(
  output: PestAdviceOutputDto,
  catalogByKey: Map<string, PestCatalogSnapshot>,
  detections: PestDetectionSummary[],
): void {
  const allowedNumbers = new Set<string>();

  for (const entry of catalogByKey.values()) {
    addNumbers(allowedNumbers, entry);
  }
  for (const detection of detections) {
    addNumbers(allowedNumbers, detection);
    allowedNumbers.add(String(Math.round(detection.confidence * 100)));
    allowedNumbers.add(normalizeNumber(detection.confidence.toFixed(2)));
  }

  assertNumbersGrounded(output.summary, allowedNumbers, 'summary');
  output.warnings.forEach((warning, index) => {
    assertNumbersGrounded(warning, allowedNumbers, `warnings[${index}]`);
  });

  const seen = new Set<string>();

  for (const [index, recommendation] of output.recommendations.entries()) {
    const key = recommendation.class_key.trim().toLowerCase();
    const catalog = catalogByKey.get(key);

    if (!catalog) {
      throw new BadRequestException({
        code: 'UNKNOWN_PEST_CLASS',
        field: `recommendations[${index}].class_key`,
        value: recommendation.class_key,
      });
    }

    if (seen.has(key)) {
      throw new BadRequestException({
        code: 'DUPLICATE_PEST_CLASS',
        field: `recommendations[${index}].class_key`,
        value: recommendation.class_key,
      });
    }
    seen.add(key);

    const exactFields = [
      ['name_id', recommendation.name_id, catalog.name_id],
      [
        'organic_solution',
        recommendation.organic_solution,
        catalog.organic_solution,
      ],
      [
        'chemical_solution',
        recommendation.chemical_solution,
        catalog.chemical_solution,
      ],
      ['prevention', recommendation.prevention, catalog.prevention],
    ] as const;

    for (const [field, actual, expected] of exactFields) {
      if (actual.trim() !== expected.trim()) {
        throw new BadRequestException({
          code: 'UNGROUNDED_PEST_ADVICE',
          field: `recommendations[${index}].${field}`,
        });
      }
    }

    const expectedSources = catalog.sources;
    if (
      recommendation.sources.length !== expectedSources.length ||
      recommendation.sources.some((source, sourceIndex) => {
        const expected = expectedSources[sourceIndex];
        return (
          source.title.trim() !== expected.title.trim() ||
          source.url.trim() !== expected.url.trim()
        );
      })
    ) {
      throw new BadRequestException({
        code: 'UNGROUNDED_PEST_ADVICE',
        field: `recommendations[${index}].sources`,
      });
    }

    assertNumbersGrounded(
      recommendation.reason,
      allowedNumbers,
      `recommendations[${index}].reason`,
    );
  }

  for (const key of catalogByKey.keys()) {
    if (!seen.has(key)) {
      throw new BadRequestException({
        code: 'MISSING_PEST_CLASS',
        field: 'recommendations',
        value: key,
      });
    }
  }
}
