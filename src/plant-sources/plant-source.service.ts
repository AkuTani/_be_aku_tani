import {
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { uniqueAliases } from '../plants/plant-name.js';
import {
  ClaudePlantingMonthsFinder,
  FoundPlantingMonths,
} from './claude-planting-months.finder.js';
import { EcocropCatalog, EcocropRow } from './ecocrop.catalog.js';
import {
  lightNeedFromEcocrop,
  lightNeedLabel,
  soilTextureLabel,
} from './format-utils.js';
import { GbifClient, GbifTaxon } from './gbif.client.js';
import { IndonesianCropNames } from './indonesian-crop-names.js';
import { normalizeName } from './name.util.js';
import {
  EvidenceCitation,
  EvidenceValue,
  PlantEvidence,
} from './plant-source.types.js';

const ECOCROP_MIRROR =
  'https://github.com/OpenCLIM/ecocrop/blob/f13577f4237604b15d85d8e43741714a2d1eb2d4/EcoCrop_DB.csv';

export type ResolvePlantSourceOptions = {
  includeAiMonths?: boolean;
};

@Injectable()
export class PlantSourceService {
  private readonly logger = new Logger(PlantSourceService.name);

  constructor(
    private readonly ecocrop: EcocropCatalog,
    private readonly gbif: GbifClient,
    private readonly names: IndonesianCropNames,
    private readonly plantingMonths: ClaudePlantingMonthsFinder,
  ) {}

  async resolve(
    rawName: string,
    extraAliases: string[] = [],
    options: ResolvePlantSourceOptions = {},
  ): Promise<PlantEvidence> {
    const query = normalizeName(rawName);
    if (!query) {
      throw new UnprocessableEntityException({ code: 'EMPTY_PLANT_NAME' });
    }

    const curated = this.names.find(query);
    let scientific = curated?.scientific_name;
    let gbifTaxon: GbifTaxon | null = null;

    if (scientific) {
      gbifTaxon = await this.gbif.matchScientific(scientific);
    } else {
      gbifTaxon = await this.gbif.findByVernacular(query);
      if (gbifTaxon) scientific = gbifTaxon.canonical_name;
    }

    if (!scientific) {
      gbifTaxon = await this.gbif.matchScientific(query);
      if (gbifTaxon) scientific = gbifTaxon.canonical_name;
    }

    if (!scientific) {
      const matches = this.ecocrop.findByCommonName(query);

      if (matches.length > 1) {
        throw new UnprocessableEntityException({
          code: 'AMBIGUOUS_PLANT_NAME',
          message: 'Nama tanaman cocok dengan lebih dari satu spesies',
          query: rawName,
          candidates: matches.map((row) => ({
            scientific_name: row.scientific_name,
            ecocrop_code: row.code,
          })),
        });
      }

      if (matches.length === 1) {
        scientific = matches[0].scientific_name;
      }
    }

    if (!scientific) {
      throw new UnprocessableEntityException({
        code: 'PLANT_NOT_IN_TRUSTED_SOURCE',
        message: 'Tanaman tidak ditemukan di sumber data terpercaya',
        query: rawName,
      });
    }

    if (!gbifTaxon) {
      gbifTaxon = await this.gbif.matchScientific(scientific);
    }

    const ecocropRow = this.ecocrop.find(scientific);

    if (!ecocropRow && !gbifTaxon) {
      throw new UnprocessableEntityException({
        code: 'PLANT_NOT_IN_TRUSTED_SOURCE',
        message: 'Tanaman tidak ditemukan di GBIF maupun ECOCROP',
        query: rawName,
      });
    }

    const resolvedScientific =
      gbifTaxon?.canonical_name ?? ecocropRow?.scientific_name ?? scientific;

    const vernaculars = gbifTaxon
      ? await this.gbif.vernacularNames(gbifTaxon.usage_key)
      : [];

    const aliases = uniqueAliases(resolvedScientific, [
      rawName,
      ...(curated?.aliases ?? []),
      ...extraAliases,
      ...vernaculars,
    ]).filter((alias) => alias.length <= 255);

    const values = ecocropRow ? this.valuesFrom(ecocropRow) : {};
    const foundMonths =
      options.includeAiMonths === false
        ? null
        : await this.plantingMonths.find(resolvedScientific).catch(() => null);

    if (foundMonths) {
      values.suitable_months = {
        value: foundMonths.months,
        source: 'CLAUDE_SEARCH',
        field: 'suitable_months',
        url: foundMonths.source_url,
        verified: false,
        confidence: foundMonths.confidence,
        model: foundMonths.model,
        prompt_version: foundMonths.prompt_version,
      };
    }

    const family = gbifTaxon?.family ?? ecocropRow?.family;
    const hasTemperature = Boolean(
      (values.temp_min_c && values.temp_max_c) ||
      (values.temp_absolute_min_c && values.temp_absolute_max_c),
    );
    const hasAgronomy =
      hasTemperature ||
      Boolean(values.suitable_months) ||
      Boolean(values.light_need);
    const grounding = hasAgronomy ? 'FULL' : 'TAXONOMY_ONLY';
    const retrievedAt = new Date().toISOString();

    this.logger.log(
      `Grounded "${rawName}" -> ${resolvedScientific} (${grounding}, ecocrop=${ecocropRow?.code ?? '-'}, gbif=${gbifTaxon?.usage_key ?? '-'}, months=${foundMonths?.months ?? '-'})`,
    );

    return {
      query: rawName,
      grounding,
      scientific_name: resolvedScientific,
      family,
      gbif_usage_key: gbifTaxon?.usage_key,
      ecocrop_code: ecocropRow?.code,
      aliases,
      facts: this.facts(resolvedScientific, family, values),
      values,
      citations: this.citations(
        gbifTaxon,
        ecocropRow,
        foundMonths,
        retrievedAt,
      ),
    };
  }

  private valuesFrom(row: EcocropRow): PlantEvidence['values'] {
    const url = `https://ecocrop.fao.org/ecocrop/srv/en/dataSheet?id=${row.code}`;
    const value = <T>(
      raw: T | undefined,
      field: string,
    ): EvidenceValue<T> | undefined =>
      raw == null ? undefined : { value: raw, source: 'ECOCROP', field, url };
    const light = lightNeedFromEcocrop(row.light_optimal_min);

    return {
      temp_min_c: value(row.temp_optimal_min_c, 'TOPMN'),
      temp_max_c: value(row.temp_optimal_max_c, 'TOPMX'),
      temp_absolute_min_c: value(row.temp_min_c, 'TMIN'),
      temp_absolute_max_c: value(row.temp_max_c, 'TMAX'),
      rain_min_mm: value(row.rain_min_mm, 'RMIN'),
      rain_max_mm: value(row.rain_max_mm, 'RMAX'),
      ph_min: value(row.ph_min, 'PHMIN'),
      ph_max: value(row.ph_max, 'PHMAX'),
      cycle_days_min: value(row.cycle_days_min, 'GMIN'),
      cycle_days_max: value(row.cycle_days_max, 'GMAX'),
      soil_texture: value(row.soil_texture, 'TEXT'),
      light_need: light
        ? {
            value: light.value,
            source: 'ECOCROP',
            field: 'LIOPMN',
            url,
            derivation: light.derivation,
          }
        : undefined,
    };
  }

  private facts(
    scientific: string,
    family: string | undefined,
    values: PlantEvidence['values'],
  ): string[] {
    const facts = [`Nama ilmiah: ${scientific}.`];

    if (family) facts.push(`Famili: ${family}.`);

    if (values.temp_absolute_min_c && values.temp_absolute_max_c) {
      facts.push(
        `Suhu absolut yang ditoleransi: ${values.temp_absolute_min_c.value}–${values.temp_absolute_max_c.value}°C.`,
      );
    }

    if (values.temp_min_c && values.temp_max_c) {
      facts.push(
        `Suhu optimal: ${values.temp_min_c.value}–${values.temp_max_c.value}°C.`,
      );
    }

    if (values.rain_min_mm && values.rain_max_mm) {
      facts.push(
        `Curah hujan tahunan: ${values.rain_min_mm.value}–${values.rain_max_mm.value} mm.`,
      );
    }

    if (values.ph_min && values.ph_max) {
      facts.push(`pH tanah: ${values.ph_min.value}–${values.ph_max.value}.`);
    }

    if (values.soil_texture) {
      facts.push(
        `Tekstur tanah: ${soilTextureLabel(values.soil_texture.value)}.`,
      );
    }

    if (values.light_need) {
      facts.push(
        `Kebutuhan cahaya: ${lightNeedLabel(values.light_need.value)}.`,
      );
    }

    if (values.cycle_days_min && values.cycle_days_max) {
      facts.push(
        `Siklus tanam: ${values.cycle_days_min.value}–${values.cycle_days_max.value} hari.`,
      );
    }

    if (values.suitable_months) {
      facts.push(
        `Bulan tanam yang dianjurkan: ${values.suitable_months.value
          .split(',')
          .join(', ')}.`,
      );
    }

    if (facts.length === 1) {
      facts.push(
        'Data agronomi (suhu, curah hujan, dan tanah) belum tersedia di sumber terpercaya.',
      );
    }

    return facts;
  }

  private citations(
    gbif: GbifTaxon | null,
    ecocrop: EcocropRow | null,
    plantingMonths: FoundPlantingMonths | null,
    retrievedAt: string,
  ): EvidenceCitation[] {
    const citations: EvidenceCitation[] = [];

    if (ecocrop) {
      citations.push({
        source: 'ECOCROP',
        title: 'FAO ECOCROP',
        url: `https://ecocrop.fao.org/ecocrop/srv/en/dataSheet?id=${ecocrop.code}`,
        retrieved_from: ECOCROP_MIRROR,
        retrieved_at: retrievedAt,
      });
    }

    if (gbif) {
      citations.push({
        source: 'GBIF',
        title: 'GBIF Backbone Taxonomy',
        url: `https://www.gbif.org/species/${gbif.usage_key}`,
        retrieved_at: retrievedAt,
      });
    }

    if (plantingMonths) {
      citations.push({
        source: 'CLAUDE_SEARCH',
        title: plantingMonths.source_title,
        url: plantingMonths.source_url,
        retrieved_at: retrievedAt,
      });
    }

    return citations;
  }
}
