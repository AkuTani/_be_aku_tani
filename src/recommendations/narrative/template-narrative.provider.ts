import { Injectable } from '@nestjs/common';
import { VERDICT_LABEL } from '../suitability.rules.js';
import { formatDate } from './format-date.js';
import type {
  Narrative,
  NarrativeInput,
  NarrativeProvider,
  NarrativeResult,
} from './narrative.types.js';

/**
 * The default narrator: deterministic, offline, free, and always available.
 *
 * This is not a placeholder for the AI — it is the baseline the AI has to beat,
 * and the fallback when Claude times out, is misconfigured, or answers with
 * something that fails validation. It only restates numbers the rules engine
 * already produced.
 */
@Injectable()
export class TemplateNarrativeProvider implements NarrativeProvider {
  readonly source = 'TEMPLATE' as const;
  readonly promptVersion = 'template-v1';

  async generate(input: NarrativeInput): Promise<NarrativeResult> {
    const startedAt = Date.now();

    return {
      narrative: this.build(input),
      source: this.source,
      model: null,
      promptVersion: this.promptVersion,
      usage: null,
      latencyMs: Date.now() - startedAt,
    };
  }

  build(input: NarrativeInput): Narrative {
    const { suitability, days, locationLabel } = input;
    const where = locationLabel ?? `wilayah ${input.adm4}`;
    const label = VERDICT_LABEL[suitability.verdict];

    const bestDayScore = suitability.perDay.reduce(
      (best, day) => (day.score > best.score ? day : best),
      suitability.perDay[0],
    );
    const bestWeather =
      days.find((day) => day.date === bestDayScore?.date) ?? days[0];

    return {
      headline: label,
      reason: this.buildReason(input, label, where, bestWeather),
      advice: this.buildAdvice(input),
      weatherSummary: this.buildWeatherSummary(days),
      cautions: this.buildCautions(input),
    };
  }

  private buildReason(
    input: NarrativeInput,
    label: string,
    where: string,
    bestWeather: NarrativeInput['days'][number] | undefined,
  ): string {
    const { crop, suitability } = input;
    const verdictClause = `${crop.name} dinilai ${label.toLowerCase()} untuk ${where} berdasarkan prakiraan ${suitability.perDay.length} hari ke depan.`;

    if (suitability.verdict === 'BISA' && bestWeather) {
      return `${verdictClause} Pada ${formatDate(bestWeather.date)} suhu ${bestWeather.tempMinC}–${bestWeather.tempMaxC}°C, kelembapan ${bestWeather.humidityAvg}%, dan curah hujan ${bestWeather.rainfallMm} mm/hari masih dalam rentang tumbuh yang dibutuhkan.`;
    }

    const limiting = suitability.limitingFactors.slice(0, 2).join(' ');
    return limiting ? `${verdictClause} ${limiting}` : verdictClause;
  }

  private buildAdvice(input: NarrativeInput): string[] {
    const { suitability, days } = input;
    const advice: string[] = [];

    if (suitability.bestWindow) {
      const { start, end } = suitability.bestWindow;
      advice.push(
        start === end
          ? `Waktu tanam terbaik: ${formatDate(start)}.`
          : `Waktu tanam terbaik: ${formatDate(start)} sampai ${formatDate(end)}.`,
      );
    } else {
      advice.push(
        'Tunda tanam sampai kondisi cuaca membaik, lalu periksa prakiraan BMKG lagi.',
      );
    }

    const extremeDates = days
      .filter((day) => day.extreme)
      .map((day) => formatDate(day.date));
    if (extremeDates.length > 0) {
      advice.push(`Hindari hari dengan cuaca ekstrem: ${extremeDates.join(', ')}.`);
    }

    advice.push(
      'Angka di atas berasal dari prakiraan BMKG; periksa kondisi lahan sebelum menanam.',
    );

    return advice;
  }

  private buildCautions(input: NarrativeInput): string[] {
    const cautions: string[] = [];

    if (input.stale) {
      cautions.push(
        'Data cuaca yang dipakai adalah data terakhir yang tersimpan karena BMKG tidak dapat dihubungi.',
      );
    }

    for (const factor of input.suitability.limitingFactors.slice(0, 3)) {
      if (!cautions.includes(factor)) {
        cautions.push(factor);
      }
    }

    return cautions;
  }

  private buildWeatherSummary(days: NarrativeInput['days']): string {
    if (days.length === 0) {
      return 'Data prakiraan cuaca tidak tersedia.';
    }

    return days
      .map(
        (day) =>
          `${formatDate(day.date)}: ${day.descriptions.join('/') || 'tanpa keterangan'}, ${day.tempMinC}–${day.tempMaxC}°C, kelembapan ${day.humidityAvg}%, hujan ${day.rainfallMm} mm`,
      )
      .join('. ');
  }
}
