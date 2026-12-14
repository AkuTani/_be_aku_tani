import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { UsersModule } from './users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PlantsModule } from './plants/plants.module.js';
import { BmkgModule } from './bmkg/bmkg.module.js';
import { AiModule } from './ai/ai.module.js';
import { ChatModule } from './chat/chat.module.js';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { RedisThrottlerStorage } from './throttler/redis-throttler.storage.js';
import { PestsModule } from './pests/pests.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const throttlers = [
          {
            name: 'default',
            ttl: Number(config.get('THROTTLE_TTL_MS') ?? 60_000),
            limit: Number(config.get('THROTTLE_LIMIT') ?? 100),
          },
        ];
        const redisUrl = config.get<string>('REDIS_URL')?.trim();

        if (!redisUrl) {
          return { throttlers };
        }

        return {
          throttlers,
          storage: new RedisThrottlerStorage(redisUrl),
        };
      },
    }),
    UsersModule,
    PrismaModule,
    PlantsModule,
    BmkgModule,
    AiModule,
    ChatModule,
    PestsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
