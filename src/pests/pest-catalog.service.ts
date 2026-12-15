import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Pest } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PestInferenceClient,
  type InferenceHealth,
} from './pest-inference.client.js';
import { PEST_CONFIG, type PestConfig } from './pest.config.js';

@Injectable()
export class PestCatalogService implements OnModuleInit {
  private readonly logger = new Logger(PestCatalogService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inference: PestInferenceClient,
    @Inject(PEST_CONFIG) private readonly config: PestConfig,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.checkInferenceCatalog();
  }

  async findAll(): Promise<Pest[]> {
    return this.prisma.pest.findMany({
      orderBy: [{ is_pest: 'desc' }, { name_id: 'asc' }],
    });
  }

  async findByClassKeys(classKeys: string[]): Promise<Map<string, Pest>> {
    const unique = [
      ...new Set(
        classKeys.map((key) => key.trim()).filter((key) => key.length > 0),
      ),
    ];
    const result = new Map<string, Pest>();
    if (unique.length === 0) {
      return result;
    }

    const rows = await this.prisma.pest.findMany({
      where: { class_key: { in: unique } },
    });
    for (const row of rows) {
      result.set(row.class_key.trim().toLowerCase(), row);
    }
    return result;
  }

  private async checkInferenceCatalog(): Promise<void> {
    let health: InferenceHealth;
    try {
      health = await this.inference.health(5_000);
    } catch (error) {
      this.logger.warn(
        `Startup check inferensi dilewati: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }

    if (!health.ready) {
      this.logger.warn(
        `Layanan inferensi belum ready (status=${health.status}).`,
      );
    }
    if (health.model_version !== this.config.modelVersion) {
      this.logger.warn(
        `Versi model inferensi (${health.model_version}) berbeda dari PEST_MODEL_VERSION (${this.config.modelVersion}).`,
      );
    }

    const pests = await this.prisma.pest.findMany({
      select: { class_key: true },
    });
    const dbKeys = new Set(
      pests.map((pest) => pest.class_key.trim().toLowerCase()),
    );
    const modelKeys = new Set(
      health.classes.map((label) => label.trim().toLowerCase()),
    );

    const missingInDb = health.classes.filter(
      (label) => !dbKeys.has(label.trim().toLowerCase()),
    );
    const extraInDb = pests
      .map((pest) => pest.class_key)
      .filter((key) => !modelKeys.has(key.trim().toLowerCase()));

    if (extraInDb.length > 0) {
      this.logger.warn(
        `Kelas katalog tidak ada di model: ${extraInDb.join(', ')}`,
      );
    }

    if (missingInDb.length > 0) {
      const message = `Kelas inferensi belum ada di katalog pests: ${missingInDb.join(', ')}. Jalankan migrasi lalu seed katalog (npm run build && npm run pests:seed).`;
      this.logger.error(message);
      throw new Error(message);
    }

    this.logger.log(
      `Startup check inferensi OK: ${health.classes.length} kelas cocok dengan katalog.`,
    );
  }
}
