import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BmkgForecastResponse, BmkgLocation } from './weather.types.js';

/** Raised for every non-2xx answer, so the caller can map 404 ≠ 500. */
export class BmkgRequestError extends Error {
  constructor(
    readonly status: number,
    readonly adm4: string,
    message: string,
  ) {
    super(message);
    this.name = 'BmkgRequestError';
  }
}

@Injectable()
export class BmkgClient {
  private readonly logger = new Logger(BmkgClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(configService: ConfigService) {
    this.baseUrl = configService.get<string>(
      'BMKG_BASE_URL',
      'https://api.bmkg.go.id/publik',
    );
    this.timeoutMs = Number(configService.get('BMKG_TIMEOUT_MS', 8000));
  }

  /** Forecast for a region code. Throws BmkgRequestError on any non-2xx. */
  async fetchForecast(adm4: string): Promise<BmkgForecastResponse> {
    return this.request<BmkgForecastResponse>(
      `/prakiraan-cuaca?adm4=${encodeURIComponent(adm4)}`,
      adm4,
    );
  }

  /**
   * The forecast payload carries the region itself, so an adm4 can be validated
   * without shipping a copy of the Kemendagri dataset. Returns null when BMKG
   * does not know the code.
   */
  async resolveRegion(adm4: string): Promise<BmkgLocation | null> {
    try {
      const response = await this.fetchForecast(adm4);
      return response.lokasi ?? response.data?.[0]?.lokasi ?? null;
    } catch (error) {
      if (error instanceof BmkgRequestError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  private async request<T>(path: string, adm4: string): Promise<T> {
    const url = `${this.baseUrl.replace(/\/$/, '')}${path}`;
    const startedAt = Date.now();

    try {
      const response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new BmkgRequestError(
          response.status,
          adm4,
          `BMKG answered ${response.status} for adm4 ${adm4}`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof BmkgRequestError) {
        throw error;
      }

      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `BMKG request failed for adm4 ${adm4} after ${Date.now() - startedAt}ms: ${reason}`,
      );
      throw new BmkgRequestError(0, adm4, `BMKG request failed: ${reason}`);
    }
  }
}
