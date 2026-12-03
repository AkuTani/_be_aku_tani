import {
  BadGatewayException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GetWeatherDto } from './dto/bmkg.dto.js';

@Injectable()
export class BmkgService {
  async getWeather(dto: GetWeatherDto) {
    const url = new URL(`https://api.bmkg.go.id/publik/prakiraan-cuaca`);
    url.searchParams.set('adm4', dto.adm4);

    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status === 404) {
      throw new NotFoundException(
        `Wilayah ${dto.adm4} tidak ditemukan di BMKG`,
      );
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `BMKG responded with status ${response.status}`,
      );
    }

    return response.json();
  }
}
