import { Injectable } from '@nestjs/common';
import { GetWeatherDto } from './dto/bmkg.dto.js';

@Injectable()
export class BmkgService {
  async getWeather(dto: GetWeatherDto) {
    const response = await fetch(
      `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${dto.adm4}`,
    );

    if (!response.ok) {
      throw new Error('Failed to fetch weather data');
    }

    return response.json();
  }
}
