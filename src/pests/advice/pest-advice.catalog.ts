import type { Pest } from '../../generated/prisma/client.js';
import type {
  PestAdviceSourceRef,
  PestCatalogSnapshot,
} from './pest-advice.types.js';

export function toCatalogSnapshot(pest: Pest): PestCatalogSnapshot {
  return {
    class_key: pest.class_key,
    name_id: pest.name_id,
    scientific_name: pest.scientific_name,
    category: pest.category,
    is_pest: pest.is_pest,
    symptoms: pest.symptoms,
    affected_plants: pest.affected_plants,
    organic_solution: pest.organic_solution,
    chemical_solution: pest.chemical_solution,
    prevention: pest.prevention,
    sources: parseSources(pest.sources),
  };
}

export function parseSources(value: unknown): PestAdviceSourceRef[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: PestAdviceSourceRef[] = [];
  for (const item of value) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      if (
        typeof record.title === 'string' &&
        typeof record.url === 'string' &&
        record.title.trim().length > 0 &&
        record.url.trim().length > 0
      ) {
        result.push({ title: record.title, url: record.url });
      }
    }
  }
  return result;
}
