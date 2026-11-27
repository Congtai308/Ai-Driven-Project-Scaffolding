import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { CONFIG, type AppConfig } from './config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  app.useBodyParser('json', { limit: '2mb' }); // báo cáo build có thể vài trăm KB
  const cfg = app.get<AppConfig>(CONFIG);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: cfg.WEB_ORIGIN });
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
  await app.listen(cfg.API_PORT);
  Logger.log(`AIPCO API http://localhost:${cfg.API_PORT}/api · LLM_PROVIDER=${cfg.LLM_PROVIDER}`, 'Bootstrap');
}

void bootstrap();
