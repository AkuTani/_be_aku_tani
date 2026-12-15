import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PestCatalogService } from '../pest-catalog.service.js';
import { PEST_CONFIG, type PestConfig } from '../pest.config.js';
import { toCatalogSnapshot } from './pest-advice.catalog.js';
import { buildDeterministicPestAdvice } from './pest-advice.fallback.js';
import {
  PEST_ADVICE_GENERATOR,
  type PestAdviceGenerator,
} from './pest-advice.generator.js';
import { assertPestAdviceGrounded } from './pest-advice.validation.js';
import type {
  PestAdviceInput,
  PestAdviceResult,
  PestCatalogSnapshot,
  PestDetectionSummary,
} from './pest-advice.types.js';

const MAX_ADVICE_CLASSES = 5;

@Injectable()
export class PestAdviceService {
  private readonly logger = new Logger(PestAdviceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: PestCatalogService,
    @Inject(PEST_CONFIG) private readonly config: PestConfig,
    @Inject(PEST_ADVICE_GENERATOR)
    private readonly generator: PestAdviceGenerator,
  ) {}

  async adviseForScan(params: {
    imageHash: string;
    modelVersion: string;
    detections: Array<{ class_key: string; confidence: number }>;
  }): Promise<PestAdviceResult> {
    const cached = await this.findCached(params.imageHash, params.modelVersion);
    if (cached) {
      return { ...cached, cached: true };
    }

    const detections = this.summarizeDetections(params.detections);
    const catalogRows = await this.catalog.findByClassKeys(
      detections.map((detection) => detection.class_key),
    );

    const catalogByKey = new Map<string, PestCatalogSnapshot>();
    for (const row of catalogRows.values()) {
      catalogByKey.set(
        row.class_key.trim().toLowerCase(),
        toCatalogSnapshot(row),
      );
    }

    const threshold = this.config.adviceConfidenceThreshold;
    const eligible = detections.filter((detection) => {
      const entry = catalogByKey.get(detection.class_key.trim().toLowerCase());
      return entry?.is_pest === true && detection.confidence >= threshold;
    });

    const anyPest = detections.some(
      (detection) =>
        catalogByKey.get(detection.class_key.trim().toLowerCase())?.is_pest ===
        true,
    );

    if (eligible.length === 0) {
      return buildDeterministicPestAdvice({
        detections,
        catalogByKey,
        fallbackReason: anyPest ? 'below_threshold' : 'no_pest',
      });
    }

    const input: PestAdviceInput = {
      detections,
      catalog: [...catalogByKey.values()],
    };

    try {
      const generated = await this.generator.generate(input);
      assertPestAdviceGrounded(generated.output, catalogByKey, detections);

      const result: PestAdviceResult = {
        source: 'llm',
        provider: generated.provider,
        model_id: generated.modelId,
        prompt_version: generated.promptVersion,
        fallback_reason: null,
        risk_level: generated.output.risk_level,
        summary: generated.output.summary.trim(),
        recommendations: generated.output.recommendations.map(
          (recommendation) => {
            const catalog = catalogByKey.get(
              recommendation.class_key.trim().toLowerCase(),
            )!;
            return {
              class_key: catalog.class_key,
              name_id: catalog.name_id,
              reason: recommendation.reason.trim(),
              organic_solution: catalog.organic_solution,
              chemical_solution: catalog.chemical_solution,
              prevention: catalog.prevention,
              sources: catalog.sources.map((source) => ({ ...source })),
            };
          },
        ),
        warnings: generated.output.warnings
          .map((warning) => warning.trim())
          .filter((warning) => warning.length > 0),
        generated_at: new Date().toISOString(),
        cached: false,
      };

      await this.saveCache(params.imageHash, params.modelVersion, result);
      return result;
    } catch (error) {
      const fallbackReason =
        error instanceof BadRequestException ? 'invalid_output' : 'llm_error';
      this.logger.warn(
        `Pest advice LLM fallback (${fallbackReason}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return buildDeterministicPestAdvice({
        detections,
        catalogByKey,
        fallbackReason,
      });
    }
  }

  private summarizeDetections(
    detections: Array<{ class_key: string; confidence: number }>,
  ): PestDetectionSummary[] {
    const grouped = new Map<string, PestDetectionSummary>();

    for (const detection of detections) {
      const label = detection.class_key.trim();
      if (!label) {
        continue;
      }

      const key = label.toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.confidence = Math.max(
          existing.confidence,
          detection.confidence,
        );
        existing.count += 1;
      } else {
        grouped.set(key, {
          class_key: label,
          confidence: detection.confidence,
          count: 1,
        });
      }
    }

    return [...grouped.values()]
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, MAX_ADVICE_CLASSES);
  }

  private async findCached(
    imageHash: string,
    modelVersion: string,
  ): Promise<PestAdviceResult | null> {
    const row = await this.prisma.pestAdvice.findUnique({
      where: {
        image_hash_model_version: {
          image_hash: imageHash,
          model_version: modelVersion,
        },
      },
    });
    if (!row) {
      return null;
    }

    const value = row.advice;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    const record = value as Partial<PestAdviceResult>;
    if (
      record.source !== 'llm' ||
      typeof record.summary !== 'string' ||
      !Array.isArray(record.recommendations)
    ) {
      return null;
    }
    return record as PestAdviceResult;
  }

  private async saveCache(
    imageHash: string,
    modelVersion: string,
    result: PestAdviceResult,
  ): Promise<void> {
    const advice = {
      ...result,
      cached: false,
    } as unknown as Prisma.InputJsonValue;

    try {
      await this.prisma.pestAdvice.upsert({
        where: {
          image_hash_model_version: {
            image_hash: imageHash,
            model_version: modelVersion,
          },
        },
        create: {
          image_hash: imageHash,
          model_version: modelVersion,
          provider: result.provider,
          model_id: result.model_id,
          prompt_version: result.prompt_version,
          advice,
        },
        update: {
          provider: result.provider,
          model_id: result.model_id,
          prompt_version: result.prompt_version,
          advice,
        },
      });
    } catch (error) {
      this.logger.warn(`Gagal menyimpan cache pest advice: ${String(error)}`);
    }
  }
}
