import { Injectable } from '@nestjs/common';
import {
  type LightNeed,
  Prisma,
  type RainTolerance,
  type Source,
  type WaterNeed,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export function normalizePlantName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function uniqueAliases(
  canonicalName: string,
  extra: string[],
): string[] {
  return [
    ...new Set(
      [canonicalName, ...extra]
        .map(normalizePlantName)
        .filter((name) => name.length > 0),
    ),
  ];
}

export type CreatePlantInput = {
  canonicalName: string;
  scientificName?: string | null;
  aliases?: string[];
  description: string;
  tempMinC: number;
  tempMaxC: number;
  humidityMinPct: number;
  humidityMaxPct: number;
  windMaxKmh: number;
  rainTolerance: RainTolerance;
  waterNeed: WaterNeed;
  lightNeed: LightNeed;
  suitableMonths: string;
  soilNotes?: string | null;
  source: Source;
  modelId?: string | null;
  promptVersion?: string | null;
};

@Injectable()
export class PlantsService {
  constructor(private readonly prisma: PrismaService) {}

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

  async createPlant(input: CreatePlantInput) {
    const canonicalName = normalizePlantName(input.canonicalName);
    const aliases = uniqueAliases(canonicalName, [
      input.scientificName ?? '',
      ...(input.aliases ?? []),
    ]);

    try {
      return await this.prisma.plant.create({
        data: {
          canonical_name: canonicalName,
          scientific_name: input.scientificName,
          description: input.description,
          temp_min_c: input.tempMinC,
          temp_max_c: input.tempMaxC,
          humidity_min_pct: input.humidityMinPct,
          humidity_max_pct: input.humidityMaxPct,
          wind_max_kmh: input.windMaxKmh,
          rain_tolerance: input.rainTolerance,
          water_need: input.waterNeed,
          light_need: input.lightNeed,
          suitable_months: input.suitableMonths,
          soil_notes: input.soilNotes,
          source: input.source,
          model_id: input.modelId,
          prompt_version: input.promptVersion,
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
}
