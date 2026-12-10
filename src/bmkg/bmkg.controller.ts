import { Controller, Get, Query } from '@nestjs/common';
import { BmkgService } from './bmkg.service.js';
import { GetWeatherDto } from './dto/bmkg.dto.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

@ApiTags('bmkg')
@Controller('/api/bmkg')
export class BmkgController {
  constructor(private readonly bmkgService: BmkgService) {}

  @Get('weather')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Get weather data' })
  async getWeather(@Query() dto: GetWeatherDto) {
    return this.bmkgService.getWeather(dto);
  }
}
