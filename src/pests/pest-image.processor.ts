import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { PEST_CONFIG, type PestConfig } from './pest.config.js';

const ALLOWED_TYPES: Record<string, { extension: string }> = {
  'image/jpeg': { extension: 'jpg' },
  'image/png': { extension: 'png' },
  'image/webp': { extension: 'webp' },
};

export interface ProcessedPestImage {
  buffer: Buffer;
  mime: string;
  extension: string;
  width: number;
  height: number;
  hash: string;
}

@Injectable()
export class PestImageProcessor {
  private readonly logger = new Logger(PestImageProcessor.name);

  constructor(@Inject(PEST_CONFIG) private readonly config: PestConfig) {}

  async process(input: Buffer): Promise<ProcessedPestImage> {
    if (input.length === 0) {
      throw new BadRequestException('File gambar kosong.');
    }

    const maxBytes = this.config.maxImageMb * 1024 * 1024;
    if (input.length > maxBytes) {
      throw new PayloadTooLargeException(
        `Ukuran gambar maksimal ${this.config.maxImageMb} MB.`,
      );
    }

    const detected = await fileTypeFromBuffer(input);
    if (!detected) {
      throw new BadRequestException(
        'Format file tidak dikenali. Hanya JPEG, PNG, atau WebP yang didukung.',
      );
    }
    const allowed = ALLOWED_TYPES[detected.mime];
    if (!allowed) {
      throw new BadRequestException(
        'Hanya JPEG, PNG, atau WebP yang didukung.',
      );
    }

    let outputBuffer: Buffer | null = null;
    let width = 0;
    let height = 0;

    try {
      let pipeline = sharp(input, {
        failOn: 'warning',
        limitInputPixels: 25_000_000,
      })
        .rotate()
        .resize({
          width: this.config.maxImageDimension,
          height: this.config.maxImageDimension,
          fit: 'inside',
          withoutEnlargement: true,
        });

      if (detected.mime === 'image/jpeg') {
        pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true });
      } else if (detected.mime === 'image/png') {
        pipeline = pipeline.png({ compressionLevel: 9 });
      } else {
        pipeline = pipeline.webp({ quality: 85 });
      }

      const output = await pipeline.toBuffer({ resolveWithObject: true });
      outputBuffer = output.data;
      width = output.info.width;
      height = output.info.height;
    } catch (error) {
      this.logger.warn(
        `Gagal memproses gambar: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadRequestException('Gambar rusak atau tidak dapat diproses.');
    }

    if (
      !outputBuffer ||
      outputBuffer.length === 0 ||
      width <= 0 ||
      height <= 0
    ) {
      throw new BadRequestException('Gambar tidak dapat diproses.');
    }

    const hash = createHash('sha256').update(outputBuffer).digest('hex');

    return {
      buffer: outputBuffer,
      mime: detected.mime,
      extension: allowed.extension,
      width,
      height,
      hash,
    };
  }
}
