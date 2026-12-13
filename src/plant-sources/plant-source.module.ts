import { Module } from '@nestjs/common';
import { ClaudePlantingMonthsFinder } from './claude-planting-months.finder.js';
import { EcocropCatalog } from './ecocrop.catalog.js';
import { GbifClient } from './gbif.client.js';
import { IndonesianCropNames } from './indonesian-crop-names.js';
import { PlantSourceController } from './plant-source.controller.js';
import { PlantSourceService } from './plant-source.service.js';

@Module({
  controllers: [PlantSourceController],
  providers: [
    ClaudePlantingMonthsFinder,
    EcocropCatalog,
    GbifClient,
    IndonesianCropNames,
    PlantSourceService,
  ],
  exports: [PlantSourceService],
})
export class PlantSourceModule {}
