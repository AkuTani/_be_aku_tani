import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { normalizeName } from './name.util.js';

export type GbifTaxon = {
  usage_key: number;
  canonical_name: string;
  scientific_name: string;
  family?: string;
  status?: string;
  confidence?: number;
};

type GbifMatch = {
  usageKey?: number;
  key?: number;
  canonicalName?: string;
  scientificName?: string;
  family?: string;
  status?: string;
  taxonomicStatus?: string;
  confidence?: number;
  matchType?: string;
};

type GbifSearchRow = {
  key?: number;
  usageKey?: number;
  canonicalName?: string;
  scientificName?: string;
  family?: string;
  taxonomicStatus?: string;
  status?: string;
  confidence?: number;
  kingdom?: string;
  vernacularNames?: Array<{
    vernacularName?: string;
    language?: string;
  }>;
};

type GbifSearch = { results?: GbifSearchRow[] };

@Injectable()
export class GbifClient {
  private readonly logger = new Logger(GbifClient.name);
  private readonly base = 'https://api.gbif.org/v1';

  constructor(private readonly config: ConfigService) {}

  async matchScientific(name: string): Promise<GbifTaxon | null> {
    if (!this.enabled) return null;

    const strict = await this.get<GbifMatch>(
      `/species/match?name=${encodeURIComponent(name)}&strict=true`,
    );

    if (strict?.matchType === 'EXACT' && (strict.confidence ?? 0) >= 90) {
      return toTaxon(strict);
    }

    const search = await this.get<GbifSearch>(
      `/species/search?q=${encodeURIComponent(name)}&rank=SPECIES&limit=20`,
    );

    const exact = (search?.results ?? []).find(
      (row) =>
        row.taxonomicStatus === 'ACCEPTED' &&
        row.kingdom === 'Plantae' &&
        normalizeName(row.canonicalName ?? '') === normalizeName(name),
    );

    return exact ? toTaxon(exact) : null;
  }

  async findByVernacular(name: string): Promise<GbifTaxon | null> {
    if (!this.enabled) return null;

    const search = await this.get<GbifSearch>(
      `/species/search?q=${encodeURIComponent(name)}&qField=VERNACULAR&rank=SPECIES&limit=100`,
    );

    const key = normalizeName(name);
    const matches = (search?.results ?? []).filter(
      (row) =>
        row.kingdom === 'Plantae' &&
        row.taxonomicStatus === 'ACCEPTED' &&
        (row.vernacularNames ?? []).some(
          (item) => normalizeName(item.vernacularName ?? '') === key,
        ),
    );

    const unique = [
      ...new Map(matches.map((row) => [row.canonicalName ?? '', row])).values(),
    ];

    if (unique.length !== 1) return null;
    return toTaxon(unique[0]);
  }

  async vernacularNames(usageKey: number): Promise<string[]> {
    if (!this.enabled) return [];

    const body = await this.get<{
      results?: Array<{ vernacularName?: string; language?: string }>;
    }>(`/species/${usageKey}/vernacularNames?limit=100`);

    return [
      ...new Set(
        (body?.results ?? [])
          .filter((row) => row.language === 'ind' && row.vernacularName)
          .map((row) => row.vernacularName!.trim()),
      ),
    ].slice(0, 10);
  }

  private get enabled(): boolean {
    return (
      this.config.get<string>('PLANT_SOURCE_GBIF_ENABLED', 'true') !== 'false'
    );
  }

  private async get<T>(path: string): Promise<T | null> {
    try {
      const response = await fetch(`${this.base}${path}`, {
        headers: {
          accept: 'application/json',
          'user-agent': this.config.get<string>(
            'PLANT_SOURCE_GBIF_USER_AGENT',
            'AkuTani/1.0 (plant-catalog)',
          ),
        },
        signal: AbortSignal.timeout(
          Number(this.config.get<string>('PLANT_SOURCE_TIMEOUT_MS', '10000')),
        ),
      });

      if (!response.ok) {
        this.logger.warn(`GBIF ${path} -> ${response.status}`);
        return null;
      }

      return (await response.json()) as T;
    } catch (error) {
      this.logger.warn(`GBIF ${path} failed: ${String(error)}`);
      return null;
    }
  }
}

function toTaxon(row: GbifMatch | GbifSearchRow): GbifTaxon | null {
  const usageKey = row.usageKey ?? row.key;
  const canonical = row.canonicalName?.trim();

  if (!usageKey || !canonical) return null;

  return {
    usage_key: usageKey,
    canonical_name: canonical,
    scientific_name: row.scientificName?.trim() ?? canonical,
    family: row.family?.trim(),
    status: row.status ?? row.taxonomicStatus,
    confidence: row.confidence,
  };
}
