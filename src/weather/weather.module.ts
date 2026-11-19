import { Module } from '@nestjs/common';
import { BmkgClient } from './bmkg.client.js';
import { WeatherService } from './weather.service.js';

@Module({
  providers: [BmkgClient, WeatherService],
  exports: [WeatherService, BmkgClient],
})
export class WeatherModule {}
