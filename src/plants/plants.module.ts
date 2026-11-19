import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PlantsService } from './plants.service.js';

@Module({
  imports: [PrismaModule],
  providers: [PlantsService],
  exports: [PlantsService],
})
export class PlantsModule {}
