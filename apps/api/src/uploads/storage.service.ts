import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

const DAY_MS = 24 * 3600 * 1000;
/** Lifetime of links to private-album photos and to media opened by moderators. */
export const SHORT_URL_TTL_SECONDS = 10 * 60;
const SAFE_KEY = /^[a-z]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;

/**
 * Private object storage. Nothing is publicly listable: every read goes through a signed URL that
 * expires. Expiry is aligned to day boundaries so a photo keeps the same URL for a day and the
 * app's image cache stays effective.
 *
 * - `local`: files under STORAGE_LOCAL_DIR, served by MediaController (development only)
 * - `s3`: AWS S3 or Cloudflare R2 (set S3_ENDPOINT for R2), presigned GET URLs
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3?: S3Client;
  private readonly root: string;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.root = path.resolve(env.STORAGE_LOCAL_DIR);
    if (env.STORAGE_DRIVER === 's3') {
      this.s3 = new S3Client({
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT,
        credentials:
          env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
            ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
            : undefined,
      });
    }
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    assertSafeKey(key);
    if (this.s3) {
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key, Body: data, ContentType: contentType, CacheControl: 'private, max-age=86400' }),
      );
      return;
    }
    const file = this.localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  /** The object's bytes, or null if it no longer exists. Server-side reads only (flash photos). */
  async read(key: string): Promise<Buffer | null> {
    assertSafeKey(key);
    try {
      if (this.s3) {
        const object = await this.s3.send(new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }));
        return object.Body ? Buffer.from(await object.Body.transformToByteArray()) : null;
      }
      return await readFile(this.localPath(key));
    } catch (error) {
      const code = (error as { name?: string; code?: string }).name ?? (error as { code?: string }).code;
      if (code === 'NoSuchKey' || code === 'NotFound' || (error as { code?: string }).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** Best effort: a failed delete is logged, never surfaced (the row pointing to it is already gone). */
  async delete(key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      assertSafeKey(key);
      if (this.s3) await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }));
      else await rm(this.localPath(key), { force: true });
    } catch (error) {
      this.logger.warn(`Could not delete ${key}: ${String(error)}`);
    }
  }

  async deletePrefix(prefix: 'avatars' | 'chat' | 'private', ownerId: string): Promise<void> {
    if (this.s3) return; // S3/R2: handled by the bucket lifecycle rule documented in docs/DEPLOYMENT.md
    await rm(path.join(this.root, prefix, ownerId), { recursive: true, force: true });
  }

  async url(key: string | null | undefined, now = Date.now()): Promise<string | null> {
    if (!key) return null;
    const expires = (Math.floor(now / DAY_MS) + 2) * DAY_MS;
    if (this.s3) {
      return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }), {
        expiresIn: Math.floor((expires - now) / 1000),
        signableHeaders: new Set(['host']),
      });
    }
    const signature = this.sign(key, expires);
    return `${this.env.PUBLIC_BASE_URL}/media/${key}?e=${expires}&s=${signature}`;
  }

  /**
   * A link that expires within minutes, for media whose access can be withdrawn (private-album
   * photos: revoking access or blocking must take effect quickly) and for moderators' views.
   */
  async shortUrl(key: string, ttlSeconds = SHORT_URL_TTL_SECONDS, now = Date.now()): Promise<string> {
    if (this.s3) {
      return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }), {
        expiresIn: ttlSeconds,
        signableHeaders: new Set(['host']),
      });
    }
    const expires = now + ttlSeconds * 1000;
    return `${this.env.PUBLIC_BASE_URL}/media/${key}?e=${expires}&s=${this.sign(key, expires)}`;
  }

  /** Local driver only: returns the file if the signature is valid and unexpired. */
  async readSigned(key: string, expires: number, signature: string, now = Date.now()): Promise<Buffer | null> {
    if (!SAFE_KEY.test(key) || !Number.isFinite(expires) || expires < now) return null;
    const expected = Buffer.from(this.sign(key, expires));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      return await readFile(this.localPath(key));
    } catch {
      return null;
    }
  }

  private sign(key: string, expires: number) {
    return createHmac('sha256', this.env.MEDIA_URL_SECRET).update(`${key}:${expires}`).digest('base64url');
  }

  private localPath(key: string) {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(this.root + path.sep)) throw new Error('Path escapes storage root');
    return file;
  }
}

function assertSafeKey(key: string) {
  if (!SAFE_KEY.test(key)) throw new Error(`Refusing unsafe storage key: ${key}`);
}
