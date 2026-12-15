import { PEST_CATALOG_SEED } from './pest-catalog.data.js';
import { assertPestCatalogCurated } from './pest-catalog.validation.js';

describe('pest catalog', () => {
  it('contains only curated and verified entries from trusted sources', () => {
    expect(() => assertPestCatalogCurated(PEST_CATALOG_SEED)).not.toThrow();
  });

  it('covers all 12 inference classes and marks them verified', () => {
    expect(PEST_CATALOG_SEED).toHaveLength(12);
    expect(PEST_CATALOG_SEED.every((entry) => entry.verified)).toBe(true);
  });

  it('does not embed numeric chemical dosage', () => {
    for (const entry of PEST_CATALOG_SEED) {
      expect(entry.chemical_solution).not.toMatch(
        /\b\d+(?:[.,]\d+)?\s*(?:mg|ml|gram|liter|%)/i,
      );
    }
  });
});
