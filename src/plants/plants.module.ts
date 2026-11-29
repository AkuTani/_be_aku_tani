import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PlantsService } from './plants.service.js';
import { PlantsController } from './plants.controller.js';
import { AiModule } from '../ai/ai.module.js';

@Module({
  imports: [PrismaModule, AiModule],
  providers: [PlantsService],
  exports: [PlantsService],
  controllers: [PlantsController],
})
export class PlantsModule {}
