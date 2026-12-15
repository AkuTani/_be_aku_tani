import { Inject, Injectable, Logger } from '@nestjs/common';
import { PEST_CONFIG, type PestConfig } from './pest.config.js';

export interface InferenceBBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface InferenceDetection {
  label: string;
  class_id: number;
  class_known: boolean;
  confidence: number;
  bbox: InferenceBBox;
}

export interface InferenceImage {
  width: number;
  height: number;
}

export interface PredictResult {
  schema_version: '1.0';
  request_id: string;
  model_version: string;
  model_status: string;
  image: InferenceImage;
  detections: InferenceDetection[];
  count: number;
  latency_ms: number;
}

export interface InferenceHealth {
  status: 'ok' | 'error';
  ready: boolean;
  model_version: string;
  model_status: string;
  classes: string[];
}

export type PestInferenceErrorKind =
  'timeout' | 'unavailable' | 'invalid_response' | 'rejected';

export class PestInferenceError extends Error {
  constructor(
    readonly kind: PestInferenceErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'PestInferenceError';
  }
}

export interface PredictInput {
  buffer: Buffer;
  mime: string;
  extension: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isIntegerAtLeast(value: unknown, min: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min;
}

function parseBBox(value: unknown): InferenceBBox | null {
  if (!isRecord(value)) {
    return null;
  }
  const { x1, y1, x2, y2 } = value;
  if (
    !isFiniteNumber(x1) ||
    !isFiniteNumber(y1) ||
    !isFiniteNumber(x2) ||
    !isFiniteNumber(y2)
  ) {
    return null;
  }
  if (x1 < 0 || y1 < 0 || x2 > 1 || y2 > 1) {
    return null;
  }
  if (x1 >= x2 || y1 >= y2) {
    return null;
  }
  return { x1, y1, x2, y2 };
}

function parseDetection(value: unknown): InferenceDetection | null {
  if (!isRecord(value)) {
    return null;
  }
  const label = value.label;
  const classId = value.class_id;
  const classKnown = value.class_known;
  const confidence = value.confidence;

  if (!isNonEmptyString(label) || label.length > 100) {
    return null;
  }
  if (!isIntegerAtLeast(classId, 0)) {
    return null;
  }
  if (typeof classKnown !== 'boolean') {
    return null;
  }
  if (!isFiniteNumber(confidence) || confidence < 0 || confidence > 1) {
    return null;
  }
  const bbox = parseBBox(value.bbox);
  if (!bbox) {
    return null;
  }

  return {
    label,
    class_id: classId,
    class_known: classKnown,
    confidence,
    bbox,
  };
}

export function parsePredictResponse(value: unknown): PredictResult | null {
  if (!isRecord(value)) {
    return null;
  }

  const requestId = value.request_id;
  const modelVersion = value.model_version;
  const modelStatus = value.model_status;
  const image = value.image;
  const rawDetections = value.detections;
  const count = value.count;
  const latencyMs = value.latency_ms;

  if (value.schema_version !== '1.0') {
    return null;
  }
  if (
    !isNonEmptyString(requestId) ||
    !isNonEmptyString(modelVersion) ||
    !isNonEmptyString(modelStatus)
  ) {
    return null;
  }
  if (!isRecord(image)) {
    return null;
  }
  const width = image.width;
  const height = image.height;
  if (!isIntegerAtLeast(width, 1) || !isIntegerAtLeast(height, 1)) {
    return null;
  }
  if (!Array.isArray(rawDetections)) {
    return null;
  }

  const detections: InferenceDetection[] = [];
  for (const item of rawDetections) {
    const detection = parseDetection(item);
    if (!detection) {
      return null;
    }
    detections.push(detection);
  }

  if (!isIntegerAtLeast(count, 0) || count !== detections.length) {
    return null;
  }
  if (!isIntegerAtLeast(latencyMs, 0)) {
    return null;
  }

  return {
    schema_version: '1.0',
    request_id: requestId,
    model_version: modelVersion,
    model_status: modelStatus,
    image: { width, height },
    detections,
    count,
    latency_ms: latencyMs,
  };
}

export function parseHealthResponse(value: unknown): InferenceHealth | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.schema_version !== undefined && value.schema_version !== '1.0') {
    return null;
  }

  const status = value.status;
  const ready = value.ready;
  const modelVersion = value.model_version;
  const modelStatus = value.model_status;
  const classes = value.classes;

  if (status !== 'ok' && status !== 'error') {
    return null;
  }
  if (typeof ready !== 'boolean') {
    return null;
  }
  if (!isNonEmptyString(modelVersion) || !isNonEmptyString(modelStatus)) {
    return null;
  }
  if (
    !Array.isArray(classes) ||
    !classes.every((item) => isNonEmptyString(item))
  ) {
    return null;
  }

  return {
    status,
    ready,
    model_version: modelVersion,
    model_status: modelStatus,
    classes: classes as string[],
  };
}

@Injectable()
export class PestInferenceClient {
  private readonly logger = new Logger(PestInferenceClient.name);

  constructor(@Inject(PEST_CONFIG) private readonly config: PestConfig) {}

  async predict(input: PredictInput): Promise<PredictResult> {
    const form = this.buildForm(input);
    const headers = this.buildHeaders();

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const outcome = await this.withTimeout(async (signal) => {
        const response = await fetch(`${this.config.inferenceUrl}/predict`, {
          method: 'POST',
          headers,
          body: form,
          signal,
        });
        const text = await response.text();
        return { status: response.status, ok: response.ok, text };
      }, this.config.inferenceTimeoutMs);

      if (outcome.status >= 500) {
        if (attempt === 1) {
          this.logger.warn(
            `Inferensi membalas HTTP ${outcome.status}; mencoba ulang sekali.`,
          );
          await this.delay(250);
          continue;
        }
        this.logger.error(
          `Inferensi gagal setelah retry: HTTP ${outcome.status} ${outcome.text.slice(0, 300)}`,
        );
        throw new PestInferenceError(
          'unavailable',
          'Layanan inferensi gagal memproses gambar.',
        );
      }

      if (!outcome.ok) {
        this.logger.error(
          `Inferensi menolak gambar: HTTP ${outcome.status} ${outcome.text.slice(0, 300)}`,
        );
        throw new PestInferenceError(
          'rejected',
          `Layanan inferensi menolak permintaan (HTTP ${outcome.status}).`,
        );
      }

      let body: unknown;
      try {
        body = JSON.parse(outcome.text);
      } catch {
        throw new PestInferenceError(
          'invalid_response',
          'Respons layanan inferensi bukan JSON yang valid.',
        );
      }

      const parsed = parsePredictResponse(body);
      if (!parsed) {
        throw new PestInferenceError(
          'invalid_response',
          'Respons layanan inferensi tidak sesuai kontrak.',
        );
      }

      const detections = parsed.detections.filter(
        (item) => item.confidence >= this.config.confidenceThreshold,
      );

      return {
        ...parsed,
        detections,
        count: detections.length,
      };
    }

    throw new PestInferenceError(
      'unavailable',
      'Layanan inferensi tidak dapat dihubungi.',
    );
  }

  async health(timeoutMs = 5_000): Promise<InferenceHealth> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...(this.config.inferenceApiKey
        ? { 'x-api-key': this.config.inferenceApiKey }
        : {}),
    };

    const outcome = await this.withTimeout(async (signal) => {
      const response = await fetch(`${this.config.inferenceUrl}/health`, {
        method: 'GET',
        headers,
        signal,
      });
      const text = await response.text();
      return { status: response.status, text };
    }, timeoutMs);

    if (outcome.status !== 200 && outcome.status !== 503) {
      throw new PestInferenceError(
        'unavailable',
        `Health check inferensi gagal (HTTP ${outcome.status}).`,
      );
    }

    let body: unknown;
    try {
      body = JSON.parse(outcome.text);
    } catch {
      throw new PestInferenceError(
        'invalid_response',
        'Health check inferensi bukan JSON yang valid.',
      );
    }

    const parsed = parseHealthResponse(body);
    if (!parsed) {
      throw new PestInferenceError(
        'invalid_response',
        'Health check inferensi tidak sesuai kontrak.',
      );
    }
    return parsed;
  }

  private buildHeaders(): Record<string, string> {
    return {
      accept: 'application/json',
      ...(this.config.inferenceApiKey
        ? { 'x-api-key': this.config.inferenceApiKey }
        : {}),
    };
  }

  private buildForm(input: PredictInput): FormData {
    const bytes = new Uint8Array(input.buffer.byteLength);
    bytes.set(input.buffer);
    const form = new FormData();
    form.append(
      'file',
      new Blob([bytes], { type: input.mime }),
      `scan.${input.extension}`,
    );
    return form;
  }

  private async withTimeout<T>(
    run: (signal: AbortSignal) => Promise<T>,
    timeoutMs: number,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await run(controller.signal);
    } catch (error) {
      if (error instanceof PestInferenceError) {
        throw error;
      }
      if (controller.signal.aborted) {
        throw new PestInferenceError(
          'timeout',
          `Permintaan ke layanan inferensi melebihi ${Math.round(timeoutMs / 1000)} detik.`,
        );
      }
      throw new PestInferenceError(
        'unavailable',
        'Layanan inferensi tidak dapat dihubungi.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
