import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { resolve } from 'node:path';
import { AppModule } from './app.module.js';
import { loadPestConfig } from './pests/pest.config.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Sajikan gambar scan dari storage lokal hanya ketika base URL publik diatur
  // (deployment produksi / VPS). Pada local dev base URL kosong sehingga
  // perilaku placeholder tetap sama.
  const pestConfig = loadPestConfig(app.get(ConfigService));
  if (pestConfig.storageDriver === 'local' && pestConfig.storagePublicBaseUrl) {
    const basePath = new URL(pestConfig.storagePublicBaseUrl).pathname.replace(
      /\/+$/,
      '',
    );
    app.useStaticAssets(resolve(pestConfig.localStorageDir), {
      prefix: basePath || '/',
      index: false,
      dotfiles: 'deny',
      maxAge: '1y',
      immutable: true,
    });
  }

  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map((origin) => origin.trim()),
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('AkuTani API')
    .setDescription('Dokumentasi API AkuTani')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
