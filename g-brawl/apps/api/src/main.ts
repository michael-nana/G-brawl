import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const workspaceEnvPath = resolve(process.cwd(), '../../.env');
  if (existsSync(workspaceEnvPath)) {
    process.loadEnvFile(workspaceEnvPath);
  }

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required');
  }

  const app = await NestFactory.create(AppModule);
  const corsOrigins = new Set([
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:8081',
    'http://127.0.0.1:8081',
    ...(process.env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  ]);
  app.enableCors({ origin: [...corsOrigins], credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3001));
}

void bootstrap();
