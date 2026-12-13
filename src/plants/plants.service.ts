import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, Source } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePlantDto } from './dto/plants.dto.js';
import {
  PLANT_PROFILE_GENERATOR,
  type PlantProfileGenerator,
} from '../ai/plant-profile.generator.js';
import { AiPlantProfileDto } from './dto/ai-plant-profile.dto.js';
import { PlantPhotoFinder } from './plant-photo.finder.js';
import {
  evaluateSuitability,
  parseBmkgForecast,
  parseBmkgForecastDays,
  profileFlags,
} from './plant-suitability.js';
import { BmkgService } from '../bmkg/bmkg.service.js';
import { PlantSourceService } from '../plant-sources/plant-source.service.js';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';
import {
  assertProfileGrounded,
  profileFromEvidence,
} from './plant-profile.from-evidence.js';
import { normalizePlantName, uniqueAliases } from './plant-name.js';

export { normalizePlantName, uniqueAliases };

export type RegroundPlantOptions = {
  useAiDescription?: boolean;
  includeAiMonths?: boolean;
  write?: boolean;
};

@Injectable()
export class PlantsService {
  private readonly logger = new Logger(PlantsService.name);

  constructor(
    private readonly prisma: PrismaService,

    @Inject(PLANT_PROFILE_GENERATOR)
    private readonly generator: PlantProfileGenerator,

    private readonly photos: PlantPhotoFinder,

    private readonly bmkg: BmkgService,

    private readonly sources: PlantSourceService,
  ) {}

  async findByName(rawName: string) {
    const alias = normalizePlantName(rawName);
    if (!alias) {
      return null;
    }

    const row = await this.prisma.plantAlias.findUnique({
      where: { alias },
      include: { plant: true },
    });

    return row?.plant ?? null;
  }

  async createPlant(dto: CreatePlantDto) {
    const canonicalName = normalizePlantName(dto.canonical_name);
    const aliases = uniqueAliases(canonicalName, [
      dto.scientific_name ?? '',
      ...(dto.aliases ?? []),
    ]);

    try {
      return await this.prisma.plant.create({
        data: {
          canonical_name: canonicalName,
          scientific_name: dto.scientific_name,
          description: dto.description,
          temp_min_c: dto.temp_min_c ?? null,
          temp_max_c: dto.temp_max_c ?? null,
          humidity_min_pct: dto.humidity_min_pct ?? null,
          humidity_max_pct: dto.humidity_max_pct ?? null,
          wind_max_kmh: dto.wind_max_kmh ?? null,
          rain_tolerance: dto.rain_tolerance ?? null,
          water_need: dto.water_need ?? null,
          light_need: dto.light_need ?? null,
          suitable_months: dto.suitable_months ?? null,
          soil_notes: dto.soil_notes,
          photo_url: dto.photo_url,
          source: dto.source,
          source_refs: dto.source_refs as Prisma.InputJsonValue | undefined,
          model_id: dto.model_id,
          prompt_version: dto.prompt_version,
          aliases: {
            create: aliases.map((alias) => ({ alias })),
          },
        },
        include: { aliases: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.findByName(canonicalName);
        if (existing) {
          return this.prisma.plant.findUniqueOrThrow({
            where: { id: existing.id },
            include: { aliases: true },
          });
        }
      }
      throw error;
    }
  }

  async resolvePlant(rawName: string, extraAliases: string[] = []) {
    const existing = await this.findByName(rawName);
    if (existing) {
      return this.withPhoto(existing.id);
    }

    const evidence = await this.sources.resolve(rawName, extraAliases);
    const generated = await this.generateWithFallback(evidence);

    const created = await this.createPlant(
      this.toCreatePlantDto(rawName, generated, evidence),
    );

    return this.withPhoto(created.id);
  }

  private async generateWithFallback(evidence: PlantEvidence): Promise<{
    profile: AiPlantProfileDto;
    modelId: string;
    promptVersion: string;
  }> {
    try {
      const generated = await this.generator.generate(evidence);
      assertProfileGrounded(generated.profile, evidence);
      return generated;
    } catch (error) {
      this.logger.warn(
        `AI description rejected; using deterministic text: ${String(error)}`,
      );

      return {
        profile: profileFromEvidence(evidence),
        modelId: 'fallback',
        promptVersion: 'deterministic',
      };
    }
  }

  async regroundPlant(id: number, options: RegroundPlantOptions = {}) {
    const plant = await this.prisma.plant.findUniqueOrThrow({
      where: { id },
      include: { aliases: true },
    });
    const aliases = plant.aliases.map((item) => item.alias);
    let evidence: PlantEvidence;

    try {
      evidence = await this.sources.resolve(plant.canonical_name, aliases, {
        includeAiMonths: options.includeAiMonths,
      });
    } catch (error) {
      const scientificName = plant.scientific_name;
      const sameName =
        scientificName != null &&
        normalizePlantName(scientificName) ===
          normalizePlantName(plant.canonical_name);

      if (!scientificName || sameName) {
        throw error;
      }

      evidence = await this.sources.resolve(scientificName, aliases, {
        includeAiMonths: options.includeAiMonths,
      });
    }

    const generated =
      options.useAiDescription === false
        ? {
            profile: profileFromEvidence(evidence),
            modelId: 'fallback',
            promptVersion: 'deterministic',
          }
        : await this.generateWithFallback(evidence);

    assertProfileGrounded(generated.profile, evidence);

    const profile = generated.profile;

    if (options.write === false) {
      return {
        dryRun: true,
        plant,
        evidence,
        profile,
      };
    }

    const updated = await this.prisma.plant.update({
      where: { id },
      data: {
        scientific_name: profile.scientific_name,
        description: profile.description,
        temp_min_c: profile.temp_min_c ?? null,
        temp_max_c: profile.temp_max_c ?? null,
        humidity_min_pct: profile.humidity_min_pct ?? null,
        humidity_max_pct: profile.humidity_max_pct ?? null,
        wind_max_kmh: profile.wind_max_kmh ?? null,
        rain_tolerance: profile.rain_tolerance ?? null,
        water_need: profile.water_need ?? null,
        light_need: profile.light_need ?? null,
        suitable_months: profile.suitable_months ?? null,
        soil_notes: profile.soil_notes ?? null,
        source: Source.GROUNDED,
        source_refs: this.sourceRefs(evidence) as Prisma.InputJsonValue,
        model_id: generated.modelId,
        prompt_version: generated.promptVersion,
        verified: false,
        verified_by_id: null,
      },
      include: { aliases: true },
    });

    await this.addAliases(id, profile.aliases);

    return this.withPhoto(updated.id);
  }

  private async withPhoto(id: number) {
    const plant = await this.prisma.plant.findUniqueOrThrow({
      where: { id },
      include: { aliases: true },
    });
    if (plant.photo_url) {
      return plant;
    }

    const photoUrl = await this.photos.find(
      plant.scientific_name,
      plant.canonical_name,
    );
    if (!photoUrl) {
      return plant;
    }

    return this.prisma.plant.update({
      where: { id },
      data: { photo_url: photoUrl },
      include: { aliases: true },
    });
  }

  private sourceRefs(evidence: PlantEvidence): Record<string, unknown> {
    return {
      grounding: evidence.grounding,
      scientific_name: evidence.scientific_name,
      values: evidence.values,
      citations: evidence.citations,
    };
  }

  private async addAliases(plantId: number, aliases: string[]): Promise<void> {
    const unique = [
      ...new Set(
        aliases.map(normalizePlantName).filter((alias) => alias.length > 0),
      ),
    ];

    if (unique.length === 0) {
      return;
    }

    await this.prisma.plantAlias.createMany({
      data: unique.map((alias) => ({ plant_id: plantId, alias })),
      skipDuplicates: true,
    });
  }

  private toCreatePlantDto(
    rawName: string,
    generated: {
      profile: AiPlantProfileDto;
      modelId: string;
      promptVersion: string;
    },
    evidence: PlantEvidence,
  ): CreatePlantDto {
    const profile = generated.profile;

    return {
      canonical_name: rawName,
      scientific_name: profile.scientific_name,
      aliases: profile.aliases,
      description: profile.description,
      temp_min_c: profile.temp_min_c,
      temp_max_c: profile.temp_max_c,
      humidity_min_pct: profile.humidity_min_pct,
      humidity_max_pct: profile.humidity_max_pct,
      wind_max_kmh: profile.wind_max_kmh,
      rain_tolerance: profile.rain_tolerance,
      water_need: profile.water_need,
      light_need: profile.light_need,
      suitable_months: profile.suitable_months,
      soil_notes: profile.soil_notes,
      source: Source.GROUNDED,
      model_id: generated.modelId,
      prompt_version: generated.promptVersion,
      source_refs: this.sourceRefs(evidence),
    };
  }

  findAll() {
    return this.prisma.plant.findMany({
      orderBy: { canonical_name: 'asc' },
      include: { aliases: true },
    });
  }

  async checkSuitability(plantId: number, adm4: string) {
    const plant = await this.prisma.plant.findUnique({
      where: { id: plantId },
    });
    if (!plant) {
      throw new NotFoundException('Plant not found');
    }

    const others = await this.prisma.plant.findMany({
      where: { id: { not: plantId } },
    });
    const forecast = parseBmkgForecast(await this.bmkg.getWeather({ adm4 }));
    const result = evaluateSuitability(
      plant,
      forecast.slots,
      forecast.localMonth,
    );
    const flags = profileFlags(plant, others);
    const incomplete = result.checks.some(
      (check) => check.status === 'skipped' && check.field !== 'light',
    );
    const marginal = result.checks.some((check) => check.status === 'warn');

    return {
      suitable: result.suitable,
      confidence:
        flags.includes('unverified_profile') ||
        flags.includes('duplicate_profile') ||
        flags.includes('year_round_months') ||
        incomplete ||
        marginal
          ? 'low'
          : 'normal',
      warnings: [
        ...flags,
        ...(incomplete ? ['incomplete_profile'] : []),
        ...(marginal ? ['marginal_conditions'] : []),
        ...forecast.warnings,
      ],
      plant: {
        id: plant.id,
        canonical_name: plant.canonical_name,
        scientific_name: plant.scientific_name,
        source: plant.source,
        light_need: plant.light_need,
        suitable_months: plant.suitable_months,
        grounding: sourceGrounding(plant.source_refs),
        verified: plant.verified,
        photo_url: plant.photo_url,
      },
      location: forecast.location,
      window: {
        from: forecast.slots[0]?.localDatetime ?? null,
        to: forecast.slots.at(-1)?.localDatetime ?? null,
        slots: forecast.slots.length,
      },
      checks: result.checks,
    };
  }

  async checkSuitabilityForecast(
    plantId: number,
    adm4: string,
    days = 3,
    now = new Date(),
  ) {
    const plant = await this.prisma.plant.findUnique({
      where: { id: plantId },
    });
    if (!plant) {
      throw new NotFoundException('Plant not found');
    }

    const others = await this.prisma.plant.findMany({
      where: { id: { not: plantId } },
    });
    const forecast = parseBmkgForecastDays(
      await this.bmkg.getWeather({ adm4 }),
      now,
      days,
    );
    const flags = profileFlags(plant, others);

    const results = forecast.days.map((day) => {
      const unknown = day.slots.length === 0;
      const partial = day.warnings.includes('partial_day');
      const result = unknown
        ? {
            suitable: false,
            checks: [
              {
                group: 'weather' as const,
                field: 'temperature' as const,
                status: 'skipped' as const,
                reason: 'Prakiraan BMKG untuk tanggal ini belum tersedia',
              },
            ],
          }
        : evaluateSuitability(plant, day.slots, day.localMonth);
      const incomplete = result.checks.some(
        (check) => check.status === 'skipped' && check.field !== 'light',
      );
      const marginal = result.checks.some((check) => check.status === 'warn');
      const status: 'suitable' | 'not_suitable' | 'unknown' = unknown
        ? 'unknown'
        : result.suitable
          ? 'suitable'
          : 'not_suitable';
      const confidence = unknown
        ? 'unknown'
        : flags.length > 0 || partial || incomplete || marginal
          ? 'low'
          : 'normal';

      return {
        date: day.date,
        status,
        suitable: unknown ? null : result.suitable,
        confidence,
        warnings: [
          ...flags,
          ...(incomplete ? ['incomplete_profile'] : []),
          ...(marginal ? ['marginal_conditions'] : []),
          ...day.warnings,
        ],
        window: {
          from: day.slots[0]?.localDatetime ?? null,
          to: day.slots.at(-1)?.localDatetime ?? null,
          slots: day.slots.length,
        },
        checks: result.checks,
      };
    });

    const suitableDays = results.filter(
      (day) => day.status === 'suitable',
    ).length;
    const notSuitableDays = results.filter(
      (day) => day.status === 'not_suitable',
    ).length;
    const unknownDays = results.filter(
      (day) => day.status === 'unknown',
    ).length;
    const partialDays = results.filter((day) =>
      day.warnings.includes('partial_day'),
    ).length;
    const marginalDays = results.filter((day) =>
      day.warnings.includes('marginal_conditions'),
    ).length;

    return {
      plant: {
        id: plant.id,
        canonical_name: plant.canonical_name,
        scientific_name: plant.scientific_name,
        source: plant.source,
        light_need: plant.light_need,
        suitable_months: plant.suitable_months,
        grounding: sourceGrounding(plant.source_refs),
        verified: plant.verified,
        photo_url: plant.photo_url,
      },
      location: forecast.location,
      summary: {
        days: results.length,
        suitableDays,
        notSuitableDays,
        unknownDays,
        partialDays,
        marginalDays,
        allSuitable: unknownDays === 0 && notSuitableDays === 0,
      },
      days: results,
    };
  }
}

function sourceGrounding(value: unknown): string | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const grounding = (value as { grounding?: unknown }).grounding;
  return typeof grounding === 'string' ? grounding : null;
}
