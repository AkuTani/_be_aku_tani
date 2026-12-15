import type { PestCatalogSeed } from './pest-catalog.data.js';

const TRUSTED_SOURCE_HOSTS = [
  'ipm.ucanr.edu',
  'extension.umn.edu',
  'fao.org',
  'bugguide.net',
] as const;

const NUMERIC_DOSE_PATTERN =
  /\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|ml|gram|g|kg|liter|l|%|sendok|tetes)\b/i;

export function assertPestCatalogCurated(entries: PestCatalogSeed[]): void {
  for (const entry of entries) {
    if (!entry.verified) {
      throw new Error(`Katalog ${entry.class_key} belum ditandai verified.`);
    }

    const hasTrustedSource = entry.sources.some((source) =>
      isTrustedSource(source.url),
    );
    if (!hasTrustedSource) {
      throw new Error(
        `Katalog ${entry.class_key} tidak memiliki sumber dari domain terpercaya.`,
      );
    }

    if (entry.sources.some((source) => source.url.startsWith('http://'))) {
      throw new Error(`Sumber ${entry.class_key} harus memakai https.`);
    }

    if (entry.chemical_solution.trim().length === 0) {
      throw new Error(`chemical_solution ${entry.class_key} kosong.`);
    }

    if (NUMERIC_DOSE_PATTERN.test(entry.chemical_solution)) {
      throw new Error(
        `chemical_solution ${entry.class_key} mengandung angka dosis yang belum terverifikasi.`,
      );
    }
  }
}

function isTrustedSource(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return TRUSTED_SOURCE_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
  } catch {
    return false;
  }
}
