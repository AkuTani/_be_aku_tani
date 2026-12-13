import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalizeName, scientificKey } from './name.util.js';

export type EcocropRow = {
  code: string;
  scientific_name: string;
  family?: string;
  synonyms: string[];
  common_names: string[];
  temp_min_c?: number;
  temp_max_c?: number;
  temp_optimal_min_c?: number;
  temp_optimal_max_c?: number;
  rain_min_mm?: number;
  rain_max_mm?: number;
  ph_min?: number;
  ph_max?: number;
  cycle_days_min?: number;
  cycle_days_max?: number;
  soil_texture?: string;
  light_optimal_min?: string;
};

@Injectable()
export class EcocropCatalog implements OnModuleInit {
  private readonly logger = new Logger(EcocropCatalog.name);
  private readonly byScientific = new Map<string, EcocropRow[]>();
  private readonly bySynonym = new Map<string, EcocropRow[]>();
  private readonly byCommonName = new Map<string, EcocropRow[]>();
  private rows = 0;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const path = this.config.get<string>(
      'PLANT_SOURCE_ECOCROP_PATH',
      'data/ecocrop/EcoCrop_DB.csv',
    );

    try {
      this.load(await readFile(resolve(path), 'utf8'));
      this.logger.log(`ECOCROP loaded: ${this.rows} crops from ${path}`);
    } catch (error) {
      this.logger.warn(`ECOCROP not loaded from ${path}: ${String(error)}`);
    }
  }

  load(csv: string): void {
    const records = parseCsv(csv.replace(/^\uFEFF/, ''));
    const header = records.shift();
    if (!header) return;

    const column = new Map(header.map((name, index) => [name.trim(), index]));

    this.byScientific.clear();
    this.bySynonym.clear();
    this.byCommonName.clear();
    this.rows = 0;

    for (const record of records) {
      const get = (name: string): string => {
        const index = column.get(name);
        return index == null ? '' : (record[index] ?? '').trim();
      };

      const scientific = get('ScientificName');
      if (!scientific) continue;

      const row: EcocropRow = {
        code: get('EcoPortCode'),
        scientific_name: scientific,
        family: familyOf(get('FAMNAME')),
        synonyms: splitList(get('SYNO')),
        common_names: splitList(get('COMNAME')),
        temp_min_c: numberOrUndefined(get('TMIN')),
        temp_max_c: numberOrUndefined(get('TMAX')),
        temp_optimal_min_c: numberOrUndefined(get('TOPMN')),
        temp_optimal_max_c: numberOrUndefined(get('TOPMX')),
        rain_min_mm: numberOrUndefined(get('RMIN')),
        rain_max_mm: numberOrUndefined(get('RMAX')),
        ph_min: numberOrUndefined(get('PHMIN')),
        ph_max: numberOrUndefined(get('PHMAX')),
        cycle_days_min: numberOrUndefined(get('GMIN')),
        cycle_days_max: numberOrUndefined(get('GMAX')),
        soil_texture: get('TEXT') || undefined,
        light_optimal_min: get('LIOPMN') || undefined,
      };

      this.rows += 1;
      push(this.byScientific, scientificKey(row.scientific_name), row);

      for (const synonym of row.synonyms) {
        push(this.bySynonym, scientificKey(synonym), row);
      }

      for (const commonName of row.common_names) {
        push(this.byCommonName, normalizeName(commonName), row);
      }
    }
  }

  find(scientificName: string): EcocropRow | null {
    const key = scientificKey(scientificName);

    return (
      pick(this.byScientific.get(key)) ??
      pick(this.bySynonym.get(key)) ??
      pick(this.byScientific.get(key.split(' ').slice(0, 2).join(' '))) ??
      null
    );
  }

  findByCommonName(name: string): EcocropRow[] {
    return uniqueByScientific(this.byCommonName.get(normalizeName(name)) ?? []);
  }
}

function push(
  map: Map<string, EcocropRow[]>,
  key: string,
  row: EcocropRow,
): void {
  if (!key) return;
  const rows = map.get(key);
  if (rows) rows.push(row);
  else map.set(key, [row]);
}

function pick(rows: EcocropRow[] | undefined): EcocropRow | null {
  if (!rows || rows.length === 0) return null;

  return [...rows].sort((a, b) => {
    const depth =
      a.scientific_name.split(' ').length - b.scientific_name.split(' ').length;
    return depth !== 0 ? depth : Number(a.code) - Number(b.code);
  })[0];
}

function uniqueByScientific(rows: EcocropRow[]): EcocropRow[] {
  const seen = new Map<string, EcocropRow>();
  for (const row of rows) {
    const key = scientificKey(row.scientific_name);
    if (!seen.has(key)) seen.set(key, row);
  }
  return [...seen.values()];
}

function familyOf(value: string): string | undefined {
  const part = value.split(':').filter(Boolean).at(-1)?.trim();
  return part || undefined;
}

function splitList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[,;]/)
        .map((part) => part.trim())
        .filter((part) => part.length > 1),
    ),
  ];
}

function numberOrUndefined(value: string): number | undefined {
  if (!value || value.toUpperCase() === 'NA') return undefined;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}
