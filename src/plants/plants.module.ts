import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PlantsService } from './plants.service.js';
import { PlantsController } from './plants.controller.js';
import { AiModule } from '../ai/ai.module.js';
import { PlantPhotoFinder } from './plant-photo.finder.js';

@Module({
  imports: [PrismaModule, AiModule],
  providers: [PlantsService, PlantPhotoFinder],
  exports: [PlantsService],
  controllers: [PlantsController],
})
export class PlantsModule {}
