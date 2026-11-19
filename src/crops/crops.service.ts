import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Crop lookup. Names are matched in a normalised form so "Kangkung Air",
 * "kangkung  air" and "kangkung" all resolve to the same row.
 */
@Injectable()
export class CropsService {
  constructor(private readonly prisma: PrismaService) {}

  /** lowercase, punctuation → space, collapsed whitespace */
  normalize(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  findByNameOrAlias(name: string) {
    const key = this.normalize(name);
    return this.prisma.crop.findFirst({
      where: {
        OR: [
          { name: key },
          { aliases: { some: { alias: key } } },
          { nameEn: key },
        ],
      },
    });
  }

  findById(id: number) {
    return this.prisma.crop.findUnique({ where: { id } });
  }

  list(query?: string, take = 100) {
    const key = query ? this.normalize(query) : '';

    return this.prisma.crop.findMany({
      where: key
        ? {
            OR: [
              { name: { contains: key } },
              { nameEn: { contains: key } },
              { aliases: { some: { alias: { contains: key } } } },
            ],
          }
        : undefined,
      orderBy: { name: 'asc' },
      take,
      select: {
        id: true,
        name: true,
        nameEn: true,
        category: true,
        waterNeed: true,
        growDaysMin: true,
        growDaysMax: true,
        source: true,
        reviewed: true,
      },
    });
  }

  count() {
    return this.prisma.crop.count();
  }
}
