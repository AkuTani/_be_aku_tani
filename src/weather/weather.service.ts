import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BmkgClient, BmkgRequestError } from './bmkg.client.js';
import { aggregateDaily } from './weather.aggregate.js';
import type { BmkgLocation, ForecastBundle } from './weather.types.js';

type CacheEntry = {
  bundle: ForecastBundle;
  freshUntil: number;
  staleUntil: number;
};

/**
 * Forecast access with a small in-process cache.
 *
 * Two lifetimes per region:
 *  - fresh (default 30 min): the cached answer is served as-is.
 *  - stale (default 6 h): if BMKG is down, the last good answer is served with
 *    `stale: true` instead of failing the whole recommendation.
 *
 * For a single VPS this is enough. Swap the Map for @nestjs/cache-manager or
 * Redis when you run more than one instance.
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly freshTtlMs: number;
  private readonly staleTtlMs: number;

  constructor(
    private readonly bmkg: BmkgClient,
    configService: ConfigService,
  ) {
    this.freshTtlMs = Number(
      configService.get('WEATHER_CACHE_TTL_MS', 1_800_000),
    );
    this.staleTtlMs = Number(
      configService.get('WEATHER_STALE_TTL_MS', 21_600_000),
    );
  }

  /** Forecast for a region, cached. Throws Nest HTTP exceptions. */
  async getForecast(adm4: string): Promise<ForecastBundle> {
    const cached = this.cache.get(adm4);
    if (cached && cached.freshUntil > Date.now()) {
      return cached.bundle;
    }

    try {
      const response = await this.bmkg.fetchForecast(adm4);
      const days = aggregateDaily(response);

      if (days.length === 0) {
        throw new BadGatewayException(
          'BMKG tidak mengembalikan data prakiraan untuk wilayah ini.',
        );
      }

      const bundle: ForecastBundle = {
        adm4,
        location: response.lokasi ?? response.data?.[0]?.lokasi ?? null,
        days,
        fetchedAt: new Date().toISOString(),
        stale: false,
      };

      const now = Date.now();
      this.cache.set(adm4, {
        bundle,
        freshUntil: now + this.freshTtlMs,
        staleUntil: now + this.staleTtlMs,
      });

      return bundle;
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }

      if (cached && cached.staleUntil > Date.now()) {
        this.logger.warn(
          `BMKG unavailable for adm4 ${adm4}; serving cached forecast from ${cached.bundle.fetchedAt}`,
        );
        return { ...cached.bundle, stale: true };
      }

      throw this.toHttpError(error, adm4);
    }
  }

  /** Resolves an adm4 into its region names, or null when BMKG doesn't know it. */
  async resolveRegion(adm4: string): Promise<BmkgLocation | null> {
    try {
      return await this.bmkg.resolveRegion(adm4);
    } catch (error) {
      throw this.toHttpError(error, adm4);
    }
  }

  /** Display label such as "Gambir, Kota Adm. Jakarta Pusat". */
  static formatRegion(location: BmkgLocation | null): string | null {
    if (!location) {
      return null;
    }
    return [location.desa, location.kotkab].filter(Boolean).join(', ') || null;
  }

  private toHttpError(error: unknown, adm4: string) {
    if (error instanceof BmkgRequestError && error.status === 404) {
      return new NotFoundException(
        `Kode wilayah BMKG "${adm4}" tidak dikenali.`,
      );
    }
    if (error instanceof BmkgRequestError) {
      return new BadGatewayException(
        'Data cuaca BMKG sedang tidak dapat diambil. Coba beberapa saat lagi.',
      );
    }
    return error;
  }
}
