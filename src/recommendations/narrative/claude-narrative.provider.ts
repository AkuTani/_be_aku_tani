import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VERDICT_LABEL } from '../suitability.rules.js';
import { formatDate } from './format-date.js';
import type {
  Narrative,
  NarrativeInput,
  NarrativeProvider,
  NarrativeResult,
} from './narrative.types.js';

export class ClaudeNarrativeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClaudeNarrativeError';
  }
}

/**
 * Prompt version. Bump it whenever the wording of the instructions or the
 * evidence payload changes: every recommendation row stores the version it was
 * produced with, so an old answer stays explainable after a prompt change.
 */
export const NARRATIVE_PROMPT_VERSION = 'rec-v1';

const SYSTEM_PROMPT = `Anda asisten pertanian untuk petani Indonesia.

Tugas Anda HANYA menjelaskan hasil analisis yang sudah dihitung sistem. Sistem sudah menetapkan keputusan; Anda tidak menghitung ulang dan tidak mengubahnya.

Aturan wajib:
1. Gunakan hanya angka yang ada pada data JSON yang diberikan. Jangan menambah, membulatkan ulang, atau mengarang angka baru.
2. Keputusan sistem pada field "verdictLabel" adalah keputusan akhir dan tidak boleh diubah.
3. Tulis dalam bahasa Indonesia dengan kalimat pendek dan sapaan "Anda".
4. Jangan menyarankan pestisida, merek dagang, atau dosis pupuk kimia.
5. Jangan menjanjikan hasil panen atau keuntungan.
6. Maksimal 3 kalimat untuk "reason", maksimal 3 butir untuk "advice" dan "cautions".

Jawab HANYA dengan objek JSON tanpa penjelasan lain:
{"headline": string, "reason": string, "advice": string[], "weatherSummary": string, "cautions": string[]}`;

type AnthropicMessageResponse = {
  content?: Array<{ type?: string; text?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string };
};

const MAX_REASON = 800;
const MAX_ITEM = 240;
const MAX_ITEMS = 4;

@Injectable()
export class ClaudeNarrativeProvider implements NarrativeProvider {
  readonly source = 'CLAUDE' as const;
  readonly promptVersion = NARRATIVE_PROMPT_VERSION;

  private readonly logger = new Logger(ClaudeNarrativeProvider.name);
  private readonly apiKey: string | null;
  private readonly model: string | null;
  private readonly timeoutMs: number;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('ANTHROPIC_API_KEY')?.trim() || null;
    this.model = configService.get<string>('ANTHROPIC_MODEL')?.trim() || null;
    this.timeoutMs = Number(configService.get('ANTHROPIC_TIMEOUT_MS', 20_000));
  }

  /** Both the key and an explicit model id are required; no guessed model ids. */
  get configured(): boolean {
    return Boolean(this.apiKey && this.model);
  }

  async generate(input: NarrativeInput): Promise<NarrativeResult> {
    if (!this.configured) {
      throw new ClaudeNarrativeError(
        'Claude narrator is not configured (ANTHROPIC_API_KEY / ANTHROPIC_MODEL).',
      );
    }

    const startedAt = Date.now();
    const response = await this.call(input);
    const text = this.extractText(response);
    const narrative = parseNarrative(text, VERDICT_LABEL[input.suitability.verdict]);

    return {
      narrative,
      source: this.source,
      model: this.model,
      promptVersion: this.promptVersion,
      usage: {
        inputTokens: response.usage?.input_tokens ?? null,
        outputTokens: response.usage?.output_tokens ?? null,
      },
      latencyMs: Date.now() - startedAt,
    };
  }

  /** The evidence the model sees: computed numbers only, never raw slots. */
  buildEvidence(input: NarrativeInput) {
    const { crop, suitability, days } = input;

    return {
      crop: {
        name: crop.name,
        tempMinC: crop.tempMinC,
        tempMaxC: crop.tempMaxC,
        humidityMin: crop.humidityMin,
        humidityMax: crop.humidityMax,
        rainfallMinMm: crop.rainfallMinMm,
        rainfallMaxMm: crop.rainfallMaxMm,
      },
      location: {
        adm4: input.adm4,
        label: input.locationLabel,
      },
      verdict: suitability.verdict,
      verdictLabel: VERDICT_LABEL[suitability.verdict],
      score: suitability.score,
      limitingFactors: suitability.limitingFactors,
      bestWindow: suitability.bestWindow,
      perDay: suitability.perDay.map((day) => ({
        date: formatDate(day.date),
        score: day.score,
        factors: day.factors,
        notes: day.notes,
      })),
      forecast: days.map((day) => ({
        date: formatDate(day.date),
        tempMinC: day.tempMinC,
        tempMaxC: day.tempMaxC,
        humidityAvg: day.humidityAvg,
        rainfallMm: day.rainfallMm,
        descriptions: day.descriptions,
        extremes: day.extremes,
      })),
      dataIsStale: input.stale,
    };
  }

  private async call(input: NarrativeInput): Promise<AnthropicMessageResponse> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey as string,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 700,
        temperature: 0.2,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: JSON.stringify(this.buildEvidence(input)),
          },
        ],
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new ClaudeNarrativeError(
        `Anthropic answered ${response.status}: ${detail.slice(0, 300)}`,
      );
    }

    return (await response.json()) as AnthropicMessageResponse;
  }

  private extractText(response: AnthropicMessageResponse): string {
    const text = (response.content ?? [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text as string)
      .join('\n')
      .trim();

    if (!text) {
      throw new ClaudeNarrativeError('Anthropic returned no text content.');
    }
    return text;
  }
}

/**
 * Parses and validates the model's JSON. Anything that does not survive this is
 * treated as a failure, so the caller falls back to the template narrator.
 *
 * The headline is overwritten with the system verdict: the model explains the
 * decision, it does not get a vote on it.
 */
export function parseNarrative(text: string, headline: string): Narrative {
  const cleaned = text
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new ClaudeNarrativeError('Narrative is not a JSON object.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(cleaned.slice(start, end + 1));
  } catch (error) {
    throw new ClaudeNarrativeError(
      `Narrative JSON did not parse: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (typeof raw !== 'object' || raw === null) {
    throw new ClaudeNarrativeError('Narrative is not an object.');
  }

  const value = raw as Record<string, unknown>;
  const reason = readString(value.reason, 'reason', MAX_REASON);
  const weatherSummary = readString(value.weatherSummary, 'weatherSummary', MAX_REASON * 2);

  return {
    headline,
    reason,
    advice: readStringList(value.advice, 'advice'),
    weatherSummary,
    cautions: readStringList(value.cautions, 'cautions'),
  };
}

function readString(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ClaudeNarrativeError(`Narrative field "${field}" is missing.`);
  }
  return value.trim().slice(0, max);
}

function readStringList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new ClaudeNarrativeError(`Narrative field "${field}" is not an array.`);
  }

  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, MAX_ITEMS)
    .map((item) => item.slice(0, MAX_ITEM));
}
