import { ConfigService } from '@nestjs/config';

export const PEST_CONFIG = Symbol('PEST_CONFIG');

export type PestStorageDriver = 'local' | 's3';

export interface PestS3Config {
  bucket: string;
  region: string;
  endpoint: string | null;
  accessKeyId: string | null;
  secretAccessKey: string | null;
  forcePathStyle: boolean;
  publicBaseUrl: string | null;
}

export interface PestConfig {
  inferenceUrl: string;
  inferenceApiKey: string | null;
  confidenceThreshold: number;
  modelVersion: string;
  maxImageMb: number;
  inferenceTimeoutMs: number;
  maxImageDimension: number;
  storageDriver: PestStorageDriver;
  localStorageDir: string;
  storagePublicBaseUrl: string | null;
  s3: PestS3Config | null;
  adviceConfidenceThreshold: number;
}

const DEFAULT_INFERENCE_URL = 'http://127.0.0.1:8000';
const DEFAULT_CONFIDENCE_THRESHOLD = 0.35;
const DEFAULT_ADVICE_CONFIDENCE_THRESHOLD = 0.6;
const DEFAULT_MODEL_VERSION = '1.0.0';
const DEFAULT_MAX_IMAGE_MB = 5;
const DEFAULT_STORAGE_DRIVER: PestStorageDriver = 'local';
const DEFAULT_LOCAL_STORAGE_DIR = 'storage';

function optional(value: string | undefined | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function normalizePublicBaseUrl(name: string, value: string | null): string | null {
  if (!value) {
    return null;
  }
  const normalized = stripTrailingSlash(value);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error(`${name} tidak valid: ${value}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${name} harus menggunakan protokol http atau https.`);
  }
  return normalized;
}

function parsePositiveNumber(
  name: string,
  raw: string | null,
  fallback: number,
): number {
  if (raw === null) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} harus berupa angka lebih dari 0.`);
  }
  return parsed;
}

function parseBoolean(
  name: string,
  raw: string | null,
  fallback: boolean,
): boolean {
  if (raw === null) {
    return fallback;
  }
  const normalized = raw.toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }
  throw new Error(`${name} harus bernilai true atau false.`);
}

export function loadPestConfig(config: ConfigService): PestConfig {
  const inferenceUrlRaw =
    optional(config.get<string>('PEST_INFERENCE_URL')) ?? DEFAULT_INFERENCE_URL;

  let inferenceUrl: string;
  try {
    const url = new URL(inferenceUrlRaw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('protokol harus http atau https');
    }
    inferenceUrl = stripTrailingSlash(url.toString());
  } catch {
    throw new Error(`PEST_INFERENCE_URL tidak valid: ${inferenceUrlRaw}`);
  }

  const confidenceThreshold = parsePositiveNumber(
    'PEST_CONFIDENCE_THRESHOLD',
    optional(config.get<string>('PEST_CONFIDENCE_THRESHOLD')),
    DEFAULT_CONFIDENCE_THRESHOLD,
  );
  if (confidenceThreshold > 1) {
    throw new Error('PEST_CONFIDENCE_THRESHOLD harus di antara 0 dan 1.');
  }

  const adviceConfidenceThreshold = parsePositiveNumber(
    'PEST_ADVICE_CONFIDENCE_THRESHOLD',
    optional(config.get<string>('PEST_ADVICE_CONFIDENCE_THRESHOLD')),
    DEFAULT_ADVICE_CONFIDENCE_THRESHOLD,
  );
  if (adviceConfidenceThreshold > 1) {
    throw new Error(
      'PEST_ADVICE_CONFIDENCE_THRESHOLD harus di antara 0 dan 1.',
    );
  }

  const maxImageMb = parsePositiveNumber(
    'PEST_MAX_IMAGE_MB',
    optional(config.get<string>('PEST_MAX_IMAGE_MB')),
    DEFAULT_MAX_IMAGE_MB,
  );
  if (!Number.isInteger(maxImageMb)) {
    throw new Error('PEST_MAX_IMAGE_MB harus berupa bilangan bulat.');
  }

  const driverRaw = (
    optional(config.get<string>('STORAGE_DRIVER')) ?? DEFAULT_STORAGE_DRIVER
  ).toLowerCase();
  if (driverRaw !== 'local' && driverRaw !== 's3') {
    throw new Error('STORAGE_DRIVER harus "local" atau "s3".');
  }
  const storageDriver: PestStorageDriver = driverRaw;

  const normalizedPublicBaseUrl = normalizePublicBaseUrl(
    'STORAGE_PUBLIC_BASE_URL',
    optional(config.get<string>('STORAGE_PUBLIC_BASE_URL')),
  );

  let s3: PestS3Config | null = null;
  if (storageDriver === 's3') {
    const bucket = optional(config.get<string>('S3_BUCKET'));
    if (!bucket) {
      throw new Error('S3_BUCKET wajib diisi ketika STORAGE_DRIVER=s3.');
    }
    const accessKeyId = optional(config.get<string>('S3_ACCESS_KEY_ID'));
    const secretAccessKey = optional(
      config.get<string>('S3_SECRET_ACCESS_KEY'),
    );
    if (
      (accessKeyId && !secretAccessKey) ||
      (!accessKeyId && secretAccessKey)
    ) {
      throw new Error(
        'S3_ACCESS_KEY_ID dan S3_SECRET_ACCESS_KEY harus diisi berpasangan.',
      );
    }
    const s3PublicBaseUrl =
      normalizePublicBaseUrl(
        'S3_PUBLIC_BASE_URL',
        optional(config.get<string>('S3_PUBLIC_BASE_URL')),
      ) ?? normalizedPublicBaseUrl;
    if (!s3PublicBaseUrl) {
      throw new Error(
        'S3_PUBLIC_BASE_URL (atau STORAGE_PUBLIC_BASE_URL) wajib diisi ketika STORAGE_DRIVER=s3 agar URL gambar dapat diakses.',
      );
    }
    s3 = {
      bucket,
      region: optional(config.get<string>('S3_REGION')) ?? 'auto',
      endpoint: optional(config.get<string>('S3_ENDPOINT')),
      accessKeyId,
      secretAccessKey,
      forcePathStyle: parseBoolean(
        'S3_FORCE_PATH_STYLE',
        optional(config.get<string>('S3_FORCE_PATH_STYLE')),
        false,
      ),
      publicBaseUrl: s3PublicBaseUrl,
    };
  }

  return {
    inferenceUrl,
    inferenceApiKey: optional(config.get<string>('PEST_INFERENCE_API_KEY')),
    confidenceThreshold,
    adviceConfidenceThreshold,
    modelVersion:
      optional(config.get<string>('PEST_MODEL_VERSION')) ??
      DEFAULT_MODEL_VERSION,
    maxImageMb,
    inferenceTimeoutMs: 15_000,
    maxImageDimension: 1600,
    storageDriver,
    localStorageDir:
      optional(config.get<string>('STORAGE_LOCAL_DIR')) ??
      DEFAULT_LOCAL_STORAGE_DIR,
    storagePublicBaseUrl: normalizedPublicBaseUrl,
    s3,
  };
}
