import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ListPestScansDto } from './dto/list-pest-scans.dto.js';
import { ScanPestDto } from './dto/scan-pest.dto.js';
import { PestCatalogService } from './pest-catalog.service.js';
import { PestImageProcessor } from './pest-image.processor.js';
import {
  PestInferenceClient,
  PestInferenceError,
  type PredictResult,
} from './pest-inference.client.js';
import { PEST_CONFIG, type PestConfig } from './pest.config.js';
import { PEST_STORAGE, type PestStorage } from './pest-storage.js';
import { PestAdviceService } from './advice/pest-advice.service.js';

type ScanWithRelations = Prisma.PestScanGetPayload<{
  include: {
    plant: { select: { id: true; canonical_name: true } };
    detections: { include: { pest: true } };
  };
}>;

@Injectable()
export class PestsService {
  private readonly logger = new Logger(PestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PEST_CONFIG) private readonly config: PestConfig,
    private readonly inference: PestInferenceClient,
    private readonly catalog: PestCatalogService,
    private readonly processor: PestImageProcessor,
    @Inject(PEST_STORAGE) private readonly storage: PestStorage,
    private readonly advice: PestAdviceService,
  ) {}

  findAllPests() {
    return this.catalog.findAll();
  }

  async scan(
    userId: number,
    dto: ScanPestDto,
    file: Express.Multer.File | undefined,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException(
        'File gambar wajib diunggah pada field "file".',
      );
    }

    const maxBytes = this.config.maxImageMb * 1024 * 1024;
    if (file.buffer.length > maxBytes) {
      throw new PayloadTooLargeException(
        `Ukuran gambar maksimal ${this.config.maxImageMb} MB.`,
      );
    }

    if (dto.plant_id !== undefined) {
      const plant = await this.prisma.plant.findUnique({
        where: { id: dto.plant_id },
        select: { id: true },
      });
      if (!plant) {
        throw new NotFoundException('Tanaman tidak ditemukan.');
      }
    }

    const processed = await this.processor.process(file.buffer);

    let prediction: PredictResult;
    try {
      prediction = await this.inference.predict({
        buffer: processed.buffer,
        mime: processed.mime,
        extension: processed.extension,
      });
    } catch (error) {
      throw this.toHttpError(error);
    }

    const catalogByKey = await this.catalog.findByClassKeys(
      prediction.detections.map((detection) => detection.label),
    );

    const unknownLabels = prediction.detections
      .map((detection) => detection.label)
      .filter((label) => !catalogByKey.has(label.trim().toLowerCase()));
    if (unknownLabels.length > 0) {
      this.logger.warn(
        `Kelas inferensi tidak ada di katalog: ${[...new Set(unknownLabels)].join(', ')}`,
      );
    }

    const imageKey = this.buildImageKey(
      userId,
      processed.hash,
      processed.extension,
    );

    await this.storage.put(imageKey, processed.buffer, processed.mime);

    const advice = await this.advice.adviseForScan({
      imageHash: processed.hash,
      modelVersion: prediction.model_version,
      detections: prediction.detections.map((detection) => ({
        class_key: detection.label,
        confidence: detection.confidence,
      })),
    });

    try {
      const scan = await this.prisma.pestScan.create({
        data: {
          user_id: userId,
          plant_id: dto.plant_id ?? null,
          image_key: imageKey,
          image_hash: processed.hash,
          image_mime: processed.mime,
          image_size: processed.buffer.length,
          image_width: processed.width,
          image_height: processed.height,
          model_version: prediction.model_version,
          model_status: prediction.model_status,
          inference_request_id: prediction.request_id,
          inference_latency_ms: prediction.latency_ms,
          detection_count: prediction.detections.length,
          advice: advice as unknown as Prisma.InputJsonValue,
          detections: {
            create: prediction.detections.map((detection) => {
              const catalogEntry = catalogByKey.get(
                detection.label.trim().toLowerCase(),
              );
              return {
                class_key: detection.label,
                class_id: detection.class_id,
                class_known:
                  detection.class_known && catalogEntry !== undefined,
                confidence: detection.confidence,
                bbox_x1: detection.bbox.x1,
                bbox_y1: detection.bbox.y1,
                bbox_x2: detection.bbox.x2,
                bbox_y2: detection.bbox.y2,
                ...(catalogEntry
                  ? { pest: { connect: { id: catalogEntry.id } } }
                  : {}),
              };
            }),
          },
        },
        include: {
          plant: { select: { id: true, canonical_name: true } },
          detections: {
            include: { pest: true },
            orderBy: { confidence: 'desc' },
          },
        },
      });

      return this.toScanResponse(scan);
    } catch (error) {
      await this.storage.delete(imageKey).catch((cleanupError: unknown) => {
        this.logger.error(
          `Gagal menghapus gambar yatim ${imageKey}: ${String(cleanupError)}`,
        );
      });
      throw error;
    }
  }

  async listScans(userId: number, query: ListPestScansDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.PestScanWhereInput = { user_id: userId };
    if (query.plant_id !== undefined) {
      where.plant_id = query.plant_id;
    }

    const [total, scans] = await Promise.all([
      this.prisma.pestScan.count({ where }),
      this.prisma.pestScan.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          plant: { select: { id: true, canonical_name: true } },
          detections: {
            include: { pest: true },
            orderBy: { confidence: 'desc' },
          },
        },
      }),
    ]);

    return {
      items: scans.map((scan) => this.toScanResponse(scan)),
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
    };
  }

  async getScan(userId: number, id: number) {
    const scan = await this.prisma.pestScan.findFirst({
      where: { id, user_id: userId },
      include: {
        plant: { select: { id: true, canonical_name: true } },
        detections: {
          include: { pest: true },
          orderBy: { confidence: 'desc' },
        },
      },
    });

    if (!scan) {
      throw new NotFoundException('Hasil scan tidak ditemukan.');
    }
    return this.toScanResponse(scan);
  }

  private buildImageKey(
    userId: number,
    hash: string,
    extension: string,
  ): string {
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `pest-scans/${userId}/${year}/${month}/${hash}.${extension}`;
  }

  private toScanResponse(scan: ScanWithRelations) {
    const detections = [...scan.detections].sort(
      (left, right) => right.confidence - left.confidence,
    );

    return {
      id: scan.id,
      plant_id: scan.plant_id,
      plant: scan.plant
        ? { id: scan.plant.id, canonical_name: scan.plant.canonical_name }
        : null,
      image_key: scan.image_key,
      image_url: this.storage.publicUrl(scan.image_key),
      image_hash: scan.image_hash,
      image: {
        mime: scan.image_mime,
        size: scan.image_size,
        width: scan.image_width,
        height: scan.image_height,
      },
      model_version: scan.model_version,
      model_status: scan.model_status,
      inference_request_id: scan.inference_request_id,
      latency_ms: scan.inference_latency_ms,
      detection_count: scan.detection_count,
      detections: detections.map((detection) => ({
        id: detection.id,
        pest_id: detection.pest_id,
        class_key: detection.class_key,
        class_id: detection.class_id,
        class_known: detection.class_known,
        confidence: detection.confidence,
        bbox: {
          x1: detection.bbox_x1,
          y1: detection.bbox_y1,
          x2: detection.bbox_x2,
          y2: detection.bbox_y2,
        },
        pest: detection.pest
          ? {
              id: detection.pest.id,
              class_key: detection.pest.class_key,
              name_id: detection.pest.name_id,
              scientific_name: detection.pest.scientific_name,
              category: detection.pest.category,
              is_pest: detection.pest.is_pest,
              symptoms: detection.pest.symptoms,
              affected_plants: detection.pest.affected_plants,
              organic_solution: detection.pest.organic_solution,
              chemical_solution: detection.pest.chemical_solution,
              prevention: detection.pest.prevention,
              sources: detection.pest.sources,
              verified: detection.pest.verified,
            }
          : null,
      })),
      advice: scan.advice ?? null,
      created_at: scan.created_at,
    };
  }

  private toHttpError(error: unknown): HttpException {
    if (error instanceof PestInferenceError) {
      switch (error.kind) {
        case 'timeout':
          return new GatewayTimeoutException(
            'Layanan inferensi tidak merespons dalam 15 detik.',
          );
        case 'invalid_response':
          return new BadGatewayException(
            'Respons layanan inferensi tidak valid.',
          );
        case 'rejected':
          return new BadGatewayException('Layanan inferensi menolak gambar.');
        case 'unavailable':
          return new BadGatewayException(
            'Layanan inferensi sedang tidak tersedia.',
          );
      }
    }
    return new BadGatewayException('Layanan inferensi gagal.');
  }
}
