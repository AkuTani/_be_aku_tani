import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import multer from 'multer';
import { PrismaModule } from '../prisma/prisma.module.js';
import { LocalPestStorage } from './local-pest-storage.js';
import { S3PestStorage } from './s3-pest-storage.js';
import { PestCatalogService } from './pest-catalog.service.js';
import { PestImageProcessor } from './pest-image.processor.js';
import { PestInferenceClient } from './pest-inference.client.js';
import { loadPestConfig, PEST_CONFIG, type PestConfig } from './pest.config.js';
import { PEST_STORAGE, type PestStorage } from './pest-storage.js';
import { PestsController } from './pests.controller.js';
import { PestsService } from './pests.service.js';
import { AiModule } from '../ai/ai.module.js';
import { PestAdviceService } from './advice/pest-advice.service.js';

@Module({
  imports: [
    PrismaModule,
    AiModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const config = loadPestConfig(configService);
        return {
          storage: multer.memoryStorage(),
          limits: {
            fileSize: config.maxImageMb * 1024 * 1024,
            files: 1,
            fields: 5,
            parts: 10,
          },
        };
      },
    }),
  ],
  controllers: [PestsController],
  providers: [
    {
      provide: PEST_CONFIG,
      inject: [ConfigService],
      useFactory: loadPestConfig,
    },
    PestInferenceClient,
    PestCatalogService,
    PestImageProcessor,
    {
      provide: PEST_STORAGE,
      inject: [PEST_CONFIG],
      useFactory: (config: PestConfig): PestStorage =>
        config.storageDriver === 's3'
          ? new S3PestStorage(config)
          : new LocalPestStorage(config),
    },
    PestsService,
    PestAdviceService,
  ],
  exports: [PestsService],
})
export class PestsModule {}
