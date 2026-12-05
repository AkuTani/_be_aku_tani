import { Injectable, Logger } from '@nestjs/common';
import { BmkgService } from '../bmkg/bmkg.service.js';
import { PlantsService } from '../plants/plants.service.js';
import { parseBmkgForecast } from '../plants/plant-suitability.js';
import { chatPromptInput } from './chat.prompt.js';
import { ChatRequestDto } from './dto/chat.dto.js';
import { GeminiChatClient } from './gemini-chat.client.js';

export type ChatResponse = {
  answer: string;
  suggestions: string[];
};

export type ChatUser = {
  adm4: string;
};

type PlantRow = Awaited<ReturnType<PlantsService['findAll']>>[number];

function formatPlantContext(plants: PlantRow[]): string {
  if (plants.length === 0) {
    return 'No plant data is available.';
  }

  return plants
    .map((plant) => {
      const aliases = plant.aliases.map((item) => item.alias).join(', ');

      const ranges = [
        plant.temp_min_c != null && plant.temp_max_c != null
          ? `temperature ${plant.temp_min_c}-${plant.temp_max_c} C`
          : null,
        plant.humidity_min_pct != null && plant.humidity_max_pct != null
          ? `humidity ${plant.humidity_min_pct}-${plant.humidity_max_pct}%`
          : null,
      ].filter((value): value is string => value !== null);

      const details = [
        `- ${plant.canonical_name}`,
        plant.scientific_name
          ? `  scientific name: ${plant.scientific_name}`
          : null,
        plant.description ? `  description: ${plant.description}` : null,
        ranges.length > 0 ? `  ${ranges.join(', ')}` : null,
        plant.water_need ? `  water need: ${plant.water_need}` : null,
        plant.light_need ? `  light need: ${plant.light_need}` : null,
        plant.soil_notes ? `  soil: ${plant.soil_notes}` : null,
        plant.suitable_months
          ? `  suitable months: ${plant.suitable_months}`
          : null,
        aliases ? `  aliases: ${aliases}` : null,
      ].filter((value): value is string => value !== null);

      return details.join('\n');
    })
    .join('\n\n');
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly gemini: GeminiChatClient,
    private readonly plantsService: PlantsService,
    private readonly bmkg: BmkgService,
  ) {}

  async chat(dto: ChatRequestDto, user: ChatUser): Promise<ChatResponse> {
    const [plants, weatherContext] = await Promise.all([
      this.plantsService.findAll(),
      this.weatherContext(user.adm4),
    ]);

    const input = chatPromptInput({
      message: dto.message.trim(),
      history: (dto.history ?? []).slice(-10),
      plantContext: formatPlantContext(plants),
      weatherContext: weatherContext ?? undefined,
    });

    const answer = await this.gemini.reply(input);

    return {
      answer: answer.trim(),
      suggestions: [],
    };
  }

  private async weatherContext(adm4: string): Promise<string | null> {
    if (!adm4) {
      return null;
    }

    try {
      const forecast = parseBmkgForecast(await this.bmkg.getWeather({ adm4 }));
      if (forecast.slots.length === 0) {
        return null;
      }

      const temperatures = forecast.slots.map((slot) => slot.temperatureC);
      const humidities = forecast.slots.map((slot) => slot.humidityPct);
      const winds = forecast.slots.map((slot) => slot.windKmh);
      const conditions = [
        ...new Set(
          forecast.slots
            .map((slot) => slot.weatherDesc)
            .filter((description) => description.length > 0),
        ),
      ];
      const location = [
        forecast.location.desa,
        forecast.location.kecamatan,
        forecast.location.kotkab,
      ]
        .filter(Boolean)
        .join(', ');

      return [
        location ? `Location: ${location}` : null,
        `Temperature: ${Math.min(...temperatures)}-${Math.max(...temperatures)} C`,
        `Humidity: ${Math.min(...humidities)}-${Math.max(...humidities)}%`,
        `Wind: up to ${Math.max(...winds)} km/h`,
        conditions.length > 0
          ? `Conditions: ${conditions.join(', ')}`
          : null,
      ]
        .filter((value): value is string => value !== null)
        .join('\n');
    } catch {
      this.logger.warn('BMKG weather context is unavailable');
      return null;
    }
  }
}