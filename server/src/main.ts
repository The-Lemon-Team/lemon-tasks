import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('LemonTasksBootstrap');
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.CORS_ORIGIN || '*' });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Lemon Tasks API')
    .setDescription(
      'Standalone Modular Task Tracker (Boards, Hero Performers, YouTube-style Comments, Task Links, Media Hub, Seasons Overview & Core Flows)',
    )
    .setVersion('0.1.0')
    .build();
  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, doc);

  const port = Number(process.env.PORT || 3030);
  await app.listen(port, '0.0.0.0');
  logger.log(`Lemon Tasks API + SSE + MCP listening on http://0.0.0.0:${port}/api`);
}

bootstrap();
