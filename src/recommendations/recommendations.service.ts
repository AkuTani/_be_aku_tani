import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Crop, Recommendation } from '../generated/prisma/client.js';
import { Prisma } from '../generated/prisma/client.js';
import { CropResolverService } from '../crops/crop-resolver.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WeatherService } from '../weather/weather.service.js';
import type { DailyWeather } from '../weather/weather.types.js';
import type {
  Narrative,
  NarrativeInput,
  NarrativeProvider,
  NarrativeResult,
  NarrativeSource,
} from './narrative/narrative.types.js';
import { NARRATIVE_PROVIDER } from './narrative/narrative.types.js';
import { TemplateNarrativeProvider } from './narrative/template-narrative.provider.js';
import type { RecommendationDay, RecommendationResponse } from './recommendation.types.js';
import {
  scoreSuitability,
  VERDICT_LABEL,
  type CropThresholds,
  type Suitability,
  type SuitabilityVerdict,
} from './suitability.rules.js';

/**
 * The pipeline from the proposal, steps 1-8, in one place:
 *
 *   profile → crop lookup → BMKG → rules engine → narrator → persist → response
 *
 * The verdict comes from the rules engine. The narrator (template now, Claude
 * when a key exists) only writes the explanation, and a failure there degrades
 * to the template instead of failing the request.
 */
@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly weather: WeatherService,
    private readonly cropResolver: CropResolverService,
    private readonly templateNarrative: TemplateNarrativeProvider,
    @Inject(NARRATIVE_PROVIDER)
    private readonly narrator: NarrativeProvider,
  ) {}

  async recommend(
    userId: number,
    cropName: string,
  ): Promise<RecommendationResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }
    if (!user.adm4) {
      throw new BadRequestException(
        'Lokasi belum diatur. Simpan kode wilayah BMKG (adm4) pada profil Anda terlebih dahulu.',
      );
    }

    const crop = await this.cropResolver.resolve(cropName);
    const forecast = await this.weather.getForecast(user.adm4);
    const thresholds = toThresholds(crop);
    const suitability = scoreSuitability(thresholds, forecast.days);
    const locationLabel = WeatherService.formatRegion(forecast.location);

    const narration = await this.narrate({
      crop: thresholds,
      adm4: user.adm4,
      locationLabel,
      suitability,
      days: forecast.days,
      stale: forecast.stale,
    });

    const perDay = buildPerDay(suitability, forecast.days);

    const saved = await this.prisma.recommendation.create({
      data: {
        userId,
        cropId: crop.id,
        adm4: user.adm4,
        verdict: suitability.verdict,
        score: suitability.score,
        limitingFactors: suitability.limitingFactors as unknown as Prisma.InputJsonValue,
        perDay: perDay as unknown as Prisma.InputJsonValue,
        bestWindowStart: toStoredDate(suitability.bestWindow?.start),
        bestWindowEnd: toStoredDate(suitability.bestWindow?.end),
        narrative: narration.narrative as unknown as Prisma.InputJsonValue,
        narrativeSource: narration.source,
        weatherSnapshot: {
          adm4: user.adm4,
          locationLabel,
          fetchedAt: forecast.fetchedAt,
          stale: forecast.stale,
          days: forecast.days,
        } as unknown as Prisma.InputJsonValue,
        model: narration.model,
        promptVersion: narration.promptVersion,
        inputTokens: narration.usage?.inputTokens ?? null,
        outputTokens: narration.usage?.outputTokens ?? null,
        latencyMs: narration.latencyMs,
      },
    });

    return this.toResponse(saved, crop);
  }

  async history(userId: number, take = 20): Promise<RecommendationResponse[]> {
    const rows = await this.prisma.recommendation.findMany({
      where: { userId },
      orderBy: { created_at: 'desc' },
      take,
      include: { crop: true },
    });

    return rows.map((row) => this.toResponse(row, row.crop));
  }

  async detail(userId: number, id: number): Promise<RecommendationResponse> {
    const row = await this.prisma.recommendation.findFirst({
      where: { id, userId },
      include: { crop: true },
    });

    if (!row) {
      throw new NotFoundException(`Rekomendasi dengan id ${id} tidak ditemukan.`);
    }

    return this.toResponse(row, row.crop);
  }

  /** One narrator attempt, one fallback. The user always gets an answer. */
  private async narrate(input: NarrativeInput): Promise<NarrativeResult> {
    try {
      return await this.narrator.generate(input);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Narator ${this.narrator.source} gagal (${reason}); memakai template.`,
      );
      return this.templateNarrative.generate(input);
    }
  }

  private toResponse(
    row: Recommendation & { crop?: Crop },
    crop: Crop,
  ): RecommendationResponse {
    const narrative = readNarrative(row.narrative, VERDICT_LABEL[row.verdict]);
    const snapshot = asRecord(row.weatherSnapshot);

    return {
      id: row.id,
      crop: {
        id: crop.id,
        name: crop.name,
        nameEn: crop.nameEn,
        latinName: crop.latinName,
        category: crop.category,
      },
      location: {
        adm4: row.adm4,
        label: typeof snapshot.locationLabel === 'string' ? snapshot.locationLabel : null,
      },
      verdict: row.verdict as SuitabilityVerdict,
      verdictLabel: VERDICT_LABEL[row.verdict],
      score: row.score,
      headline: narrative.headline,
      reason: narrative.reason,
      advice: narrative.advice,
      weatherSummary: narrative.weatherSummary,
      cautions: narrative.cautions,
      limitingFactors: asStringList(row.limitingFactors),
      bestWindow:
        row.bestWindowStart && row.bestWindowEnd
          ? {
              start: toIsoDate(row.bestWindowStart),
              end: toIsoDate(row.bestWindowEnd),
            }
          : null,
      perDay: Array.isArray(row.perDay)
        ? (row.perDay as unknown as RecommendationDay[])
        : [],
      narrative: {
        source: row.narrativeSource as NarrativeSource,
        model: row.model,
        promptVersion: row.promptVersion ?? '',
        latencyMs: row.latencyMs,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
      },
      weather: {
        fetchedAt:
          typeof snapshot.fetchedAt === 'string'
            ? snapshot.fetchedAt
            : row.created_at.toISOString(),
        stale: snapshot.stale === true,
      },
      createdAt: row.created_at.toISOString(),
    };
  }
}

function toThresholds(crop: Crop): CropThresholds {
  return {
    name: crop.name,
    tempMinC: crop.tempMinC,
    tempMaxC: crop.tempMaxC,
    humidityMin: crop.humidityMin,
    humidityMax: crop.humidityMax,
    rainfallMinMm: crop.rainfallMinMm,
    rainfallMaxMm: crop.rainfallMaxMm,
  };
}

/** Merges the rule-engine day scores with the weather that produced them. */
function buildPerDay(
  suitability: Suitability,
  days: DailyWeather[],
): RecommendationDay[] {
  const finiteOrNull = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;

  return suitability.perDay.map((day) => {
    const weather = days.find((entry) => entry.date === day.date);

    return {
      date: day.date,
      score: day.score,
      verdict: day.verdict,
      tempMinC: finiteOrNull(weather?.tempMinC),
      tempMaxC: finiteOrNull(weather?.tempMaxC),
      humidityAvg: finiteOrNull(weather?.humidityAvg),
      rainfallMm: finiteOrNull(weather?.rainfallMm),
      notes: day.notes,
    };
  });
}

function toStoredDate(isoDate: string | undefined): Date | null {
  return isoDate ? new Date(`${isoDate}T00:00:00.000Z`) : null;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Stored JSON is read defensively: an old row must never crash the endpoint. */
function readNarrative(value: unknown, fallbackHeadline: string): Narrative {
  const record = asRecord(value);

  return {
    headline:
      typeof record.headline === 'string' ? record.headline : fallbackHeadline,
    reason: typeof record.reason === 'string' ? record.reason : '',
    advice: asStringList(record.advice),
    weatherSummary:
      typeof record.weatherSummary === 'string' ? record.weatherSummary : '',
    cautions: asStringList(record.cautions),
  };
}
