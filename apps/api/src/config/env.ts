import { z } from 'zod';

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

/**
 * Every environment variable the API reads, validated once at startup.
 * A missing or malformed value stops the process with a readable message
 * instead of failing later at request time.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),
    /**
     * Browser origins allowed to call the API (the Expo web build), comma-separated, e.g.
     * `https://app.nearwave.app`. Native apps send no Origin and don't need it. Outside
     * production every origin is allowed, so `expo start --web` works on any port or LAN IP.
     */
    CORS_ORIGINS: optionalString,

    DATABASE_URL: z.string().min(1),
    REDIS_URL: optionalString,

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL: z.string().default('30d'),
    TERMS_VERSION: z.string().default('2026-12'),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().default('storage'),
    S3_BUCKET: optionalString,
    S3_REGION: z.string().default('auto'),
    S3_ENDPOINT: optionalString,
    S3_ACCESS_KEY_ID: optionalString,
    S3_SECRET_ACCESS_KEY: optionalString,
    MEDIA_URL_SECRET: z.string().min(32, 'MEDIA_URL_SECRET must be at least 32 characters'),

    MAIL_DRIVER: z.enum(['log', 'smtp']).default('log'),
    SMTP_URL: optionalString,
    MAIL_FROM: z.string().default('Nearwave <no-reply@nearwave.app>'),

    FCM_SERVICE_ACCOUNT_B64: optionalString,

    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    /** New conversations one member can start per day (existing conversations are unlimited). */
    NEW_CHATS_PER_DAY: z.coerce.number().int().positive().default(50),
    /** Launch mode: every premium-capable feature is unlocked for everyone. Set false once paid plans exist. */
    ALL_FEATURES_FREE: z.stringbool().default(true),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === 's3' && !env.S3_BUCKET) {
      ctx.addIssue({ code: 'custom', path: ['S3_BUCKET'], message: 'required when STORAGE_DRIVER=s3' });
    }
    if (env.MAIL_DRIVER === 'smtp' && !env.SMTP_URL) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_URL'], message: 'required when MAIL_DRIVER=smtp' });
    }
    if (env.NODE_ENV === 'production') {
      if (env.STORAGE_DRIVER === 'local') {
        ctx.addIssue({ code: 'custom', path: ['STORAGE_DRIVER'], message: 'use s3 in production' });
      }
      if (env.MAIL_DRIVER === 'log') {
        ctx.addIssue({ code: 'custom', path: ['MAIL_DRIVER'], message: 'use smtp in production' });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parses `process.env` once. Module options that are evaluated at import time read from here. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  if (cached && source === process.env) return cached;
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  if (source === process.env) cached = result.data;
  return result.data;
}
