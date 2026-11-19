import { Injectable } from '@nestjs/common';
import {
  type LightNeed,
  Prisma,
  type RainTolerance,
  type Source,
  type WaterNeed,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePlantDto } from './dto/plants.dto.js';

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
          temp_min_c: dto.temp_min_c,
          temp_max_c: dto.temp_max_c,
          humidity_min_pct: dto.humidity_min_pct,
          humidity_max_pct: dto.humidity_max_pct,
          wind_max_kmh: dto.wind_max_kmh,
          rain_tolerance: dto.rain_tolerance,
          water_need: dto.water_need,
          light_need: dto.light_need,
          suitable_months: dto.suitable_months,
          soil_notes: dto.soil_notes,
          source: dto.source,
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
}
