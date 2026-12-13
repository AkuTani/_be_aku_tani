import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PlantsService } from './plants.service.js';
import { PlantsController } from './plants.controller.js';
import { AiModule } from '../ai/ai.module.js';
import { PlantPhotoFinder } from './plant-photo.finder.js';
import { BmkgModule } from '../bmkg/bmkg.module.js';
import { PlantSourceModule } from '../plant-sources/plant-source.module.js';

@Module({
  imports: [PrismaModule, AiModule, BmkgModule, PlantSourceModule],
  providers: [PlantsService, PlantPhotoFinder],
  exports: [PlantsService],
  controllers: [PlantsController],
})
export class PlantsModule {}
