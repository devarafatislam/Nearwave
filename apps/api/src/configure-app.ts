import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';

type CorsOptions = Exclude<Parameters<NestExpressApplication['enableCors']>[0], undefined | ((...args: never[]) => unknown)>;

/**
 * Which browser origins may call the API. Only the web build needs this: phones send no Origin.
 * Sign-in is a bearer header, never a cookie, so an allowed origin gets no ambient access.
 * Development and tests accept any origin; production only the ones listed in CORS_ORIGINS.
 */
export function corsOptions(env: Pick<Env, 'NODE_ENV' | 'CORS_ORIGINS'>): CorsOptions {
  const listed = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return {
    origin: env.NODE_ENV !== 'production' ? true : listed.length > 0 ? listed : false,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  };
}

/** HTTP setup shared by `main.ts` and the e2e tests, so tests exercise the real pipeline. */
export function configureApp(app: NestExpressApplication) {
  app.enableCors(corsOptions(app.get<Env>(ENV)));
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.useBodyParser('json', { limit: '64kb' });
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
