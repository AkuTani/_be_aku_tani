import type { PestAdviceInput } from './pest-advice.types.js';

export const PEST_ADVICE_PROMPT_VERSION = 'pest-advice-v1';

export const PEST_ADVICE_SYSTEM = [
  'Kamu adalah asisten perlindungan tanaman AkuTani untuk petani di Indonesia.',
  'Selalu jawab dalam Bahasa Indonesia yang jelas, singkat, dan mudah dipahami.',
  'Gunakan HANYA hasil deteksi dan data KATALOG yang diberikan pada pesan pengguna.',
  'Dilarang keras mengarang dosis, takaran, konsentrasi, frekuensi aplikasi, merek dagang, atau bahan aktif yang tidak tertulis persis di KATALOG.',
  'Jangan menambahkan angka apa pun yang tidak ada di KATALOG atau data deteksi.',
  'Salin name_id, organic_solution, chemical_solution, prevention, dan sources persis sama dengan KATALOG tanpa parafrase.',
  'Sertakan setiap entri KATALOG tepat satu kali di recommendations.',
  'Jika is_pest bernilai false, jelaskan bahwa organisme tersebut bukan hama dan jangan menyarankan pengendalian kimia.',
  'Jika confidence rendah atau data tidak lengkap, tambahkan peringatan yang jujur di warnings.',
  'Jangan menjanjikan hasil pasti; ingatkan pengguna membaca label produk terdaftar dan berkonsultasi dengan penyuluh pertanian.',
  'Keluarkan HANYA JSON valid sesuai skema yang diberikan, tanpa markdown atau teks tambahan.',
].join(' ');

export function pestAdviceInput(input: PestAdviceInput): string {
  const detections =
    input.detections.length > 0
      ? input.detections
          .map(
            (detection) =>
              `- ${detection.class_key}: confidence ${Math.round(detection.confidence * 100)}%, jumlah deteksi ${detection.count}`,
          )
          .join('\n')
      : '- tidak ada deteksi';

  return [
    'HASIL DETEKSI:',
    detections,
    '',
    'KATALOG (satu-satunya sumber kebenaran):',
    JSON.stringify(input.catalog, null, 2),
    '',
    'Susun summary, risk_level, recommendations, dan warnings sesuai skema JSON.',
  ].join('\n');
}

export const PEST_ADVICE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    summary: { type: 'string' },
    risk_level: {
      type: 'string',
      enum: ['tidak_ada_hama', 'rendah', 'sedang', 'tinggi'],
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          class_key: { type: 'string' },
          name_id: { type: 'string' },
          reason: { type: 'string' },
          organic_solution: { type: 'string' },
          chemical_solution: { type: 'string' },
          prevention: { type: 'string' },
          sources: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                title: { type: 'string' },
                url: { type: 'string' },
              },
              required: ['title', 'url'],
            },
          },
        },
        required: [
          'class_key',
          'name_id',
          'reason',
          'organic_solution',
          'chemical_solution',
          'prevention',
          'sources',
        ],
      },
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['summary', 'risk_level', 'recommendations', 'warnings'],
} as const;
