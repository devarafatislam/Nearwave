import 'dotenv/config';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { loadEnv } from './config/env.js';
import { RedisIoAdapter } from './redis-io.adapter.js';
import { configureApp } from './configure-app.js';

const env = loadEnv();

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  logger: new ConsoleLogger({
    json: env.NODE_ENV === 'production',
    logLevels: env.NODE_ENV === 'production' ? ['log', 'warn', 'error', 'fatal'] : ['log', 'warn', 'error', 'fatal', 'debug'],
  }),
  bodyParser: true,
});

configureApp(app);

if (env.REDIS_URL) {
  const adapter = new RedisIoAdapter(app);
  adapter.connect(env.REDIS_URL);
  app.useWebSocketAdapter(adapter);
}

if (env.NODE_ENV !== 'production') {
  const config = new DocumentBuilder()
    .setTitle('Nearwave API')
    .setDescription('Location-based social discovery: nearby people, profiles, message requests and chat.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
}

const server = app.getHttpServer();
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

await app.listen(env.PORT, '0.0.0.0');
new ConsoleLogger('Bootstrap').log(`Nearwave API listening on :${env.PORT}${env.NODE_ENV !== 'production' ? ' (docs at /docs)' : ''}`);
