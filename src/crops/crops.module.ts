import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CropResolverService } from './crop-resolver.service.js';
import { CropsController } from './crops.controller.js';
import { CropsService } from './crops.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [CropsController],
  providers: [CropsService, CropResolverService],
  exports: [CropsService, CropResolverService],
})
export class CropsModule {}
