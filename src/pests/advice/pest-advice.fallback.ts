import type {
  PestAdviceFallbackReason,
  PestAdviceRecommendation,
  PestAdviceResult,
  PestAdviceRiskLevel,
  PestCatalogSnapshot,
  PestDetectionSummary,
} from './pest-advice.types.js';

export const PEST_ADVICE_FALLBACK_VERSION = 'pest-advice-fallback-v1';

export function buildDeterministicPestAdvice(args: {
  detections: PestDetectionSummary[];
  catalogByKey: Map<string, PestCatalogSnapshot>;
  fallbackReason: PestAdviceFallbackReason;
}): PestAdviceResult {
  const { detections, catalogByKey, fallbackReason } = args;

  const known = detections
    .map((detection) => ({
      detection,
      catalog: catalogByKey.get(detection.class_key.trim().toLowerCase()),
    }))
    .filter(
      (
        item,
      ): item is {
        detection: PestDetectionSummary;
        catalog: PestCatalogSnapshot;
      } => item.catalog !== undefined,
    )
    .sort((a, b) => b.detection.confidence - a.detection.confidence);

  const recommendations: PestAdviceRecommendation[] = known.map(
    ({ detection, catalog }) => ({
      class_key: catalog.class_key,
      name_id: catalog.name_id,
      reason: catalog.is_pest
        ? `Terdeteksi ${catalog.name_id} dengan confidence ${Math.round(detection.confidence * 100)}% (${detection.count} area).`
        : `${catalog.name_id} terdeteksi, tetapi bukan hama tanaman.`,
      organic_solution: catalog.organic_solution,
      chemical_solution: catalog.chemical_solution,
      prevention: catalog.prevention,
      sources: catalog.sources.map((source) => ({ ...source })),
    }),
  );

  const pests = known.filter(({ catalog }) => catalog.is_pest);
  const unknownKeys = [
    ...new Set(
      detections
        .map((detection) => detection.class_key.trim())
        .filter((key) => !catalogByKey.has(key.toLowerCase())),
    ),
  ];

  const warnings: string[] = [];

  if (fallbackReason === 'below_threshold') {
    warnings.push(
      'Saran AI tidak dipanggil karena confidence deteksi di bawah ambang; saran disusun langsung dari katalog.',
    );
  } else if (
    fallbackReason === 'llm_error' ||
    fallbackReason === 'invalid_output'
  ) {
    warnings.push(
      'Saran AI sedang tidak tersedia; saran disusun langsung dari katalog.',
    );
  }

  if (detections.length === 0) {
    warnings.push('Tidak ada deteksi pada foto.');
  }

  if (unknownKeys.length > 0) {
    warnings.push(
      `Kelas deteksi tidak ada di katalog: ${unknownKeys.join(', ')}.`,
    );
  }

  const nonPestNames = known
    .filter(({ catalog }) => !catalog.is_pest)
    .map(({ catalog }) => catalog.name_id);

  if (nonPestNames.length > 0) {
    warnings.push(
      `${nonPestNames.join(', ')} bukan hama tanaman sehingga tidak perlu dikendalikan dengan pestisida.`,
    );
  }

  warnings.push(
    'Gunakan pestisida hanya sesuai label produk terdaftar dan konsultasikan dengan penyuluh pertanian.',
  );

  return {
    source: 'fallback',
    provider: 'deterministic',
    model_id: null,
    prompt_version: PEST_ADVICE_FALLBACK_VERSION,
    fallback_reason: fallbackReason,
    risk_level: riskLevelFrom(pests.map((item) => item.detection)),
    summary: buildSummary(known, pests),
    recommendations,
    warnings,
    generated_at: new Date().toISOString(),
    cached: false,
  };
}

function riskLevelFrom(
  pestDetections: PestDetectionSummary[],
): PestAdviceRiskLevel {
  if (pestDetections.length === 0) {
    return 'tidak_ada_hama';
  }

  const maxConfidence = Math.max(
    ...pestDetections.map((detection) => detection.confidence),
  );
  const totalCount = pestDetections.reduce(
    (sum, detection) => sum + detection.count,
    0,
  );

  if (maxConfidence >= 0.8 || totalCount >= 3) {
    return 'tinggi';
  }
  if (maxConfidence >= 0.5) {
    return 'sedang';
  }
  return 'rendah';
}

function buildSummary(
  known: Array<{ catalog: PestCatalogSnapshot }>,
  pests: Array<{ catalog: PestCatalogSnapshot }>,
): string {
  if (known.length === 0) {
    return 'Tidak ada hama yang dikenali dari katalog pada hasil scan ini.';
  }

  if (pests.length === 0) {
    const names = known.map((item) => item.catalog.name_id).join(', ');
    return `Tidak ada hama tanaman pada hasil scan. ${names} bukan hama.`;
  }

  const names = pests.map((item) => item.catalog.name_id).join(', ');
  return `Terdeteksi ${pests.length} jenis hama pada foto: ${names}. Ikuti langkah pengendalian dari katalog di bawah ini.`;
}
