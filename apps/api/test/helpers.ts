import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import sharp from 'sharp';
import { configureApp } from '../src/configure-app.js';
import { MailService, type MailMessage } from '../src/mail/mail.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

export interface TestUser {
  id: string;
  email: string;
  password: string;
  token: string;
  refreshToken: string;
}

export interface Harness {
  app: NestExpressApplication;
  http: ReturnType<NestExpressApplication['getHttpServer']>;
  prisma: PrismaService;
  /** Last 6-digit code emailed to each address. */
  codes: Map<string, string>;
  close(): Promise<void>;
}

/** Dhaka city centre: every distance in the tests is measured from here. */
export const ORIGIN = { latitude: 23.7808, longitude: 90.4067 };

/** A point `km` kilometres north-east of ORIGIN. */
export function offset(km: number) {
  const d = km / Math.SQRT2;
  return {
    latitude: ORIGIN.latitude + d / 111.32,
    longitude: ORIGIN.longitude + d / (111.32 * Math.cos((ORIGIN.latitude * Math.PI) / 180)),
  };
}

export async function createHarness(): Promise<Harness> {
  const { AppModule } = await import('../src/app.module.js');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.listen(0);

  const codes = new Map<string, string>();
  const mail = app.get(MailService);
  mail.send = async (message: MailMessage) => {
    const code = /(\d{6})/.exec(message.subject)?.[1];
    if (code) codes.set(message.to, code);
  };

  const prisma = app.get(PrismaService);
  await resetDatabase(prisma);
  return { app, http: app.getHttpServer(), prisma, codes, close: () => app.close() };
}

export async function resetDatabase(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE users, user_sessions, revoked_session_families RESTART IDENTITY CASCADE`);
}

export async function testImage(width = 600, height = 600, format: 'png' | 'jpeg' = 'png') {
  const image = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 120 } } });
  return format === 'png' ? image.png().toBuffer() : image.jpeg().toBuffer();
}

/** Waits for the async mail mock to record a code (verification mail is sent in the background). */
export async function codeFor(h: Harness, email: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const code = h.codes.get(email);
    if (code) return code;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`No code emailed to ${email}`);
}

let counter = 0;

/** A fully onboarded adult with a location. */
export async function onboardedUser(
  h: Harness,
  name: string,
  location: { latitude: number; longitude: number } | null,
  options: { dob?: string; interestSlugs?: string[] } = {},
): Promise<TestUser> {
  counter += 1;
  const email = `${name.toLowerCase()}${counter}@test.nearwave.dev`;
  const password = 'Password123';
  const registered = await request(h.http).post('/auth/register').send({ email, password, acceptTerms: true }).expect(201);
  const token = registered.body.accessToken as string;
  const auth = { Authorization: `Bearer ${token}` };

  await request(h.http).post('/auth/email/verify').set(auth).send({ code: await codeFor(h, email) }).expect(204);
  const interests = await h.prisma.interest.findMany({
    where: { slug: { in: options.interestSlugs ?? ['coffee', 'hiking'] } },
    select: { id: true },
  });
  await request(h.http)
    .put('/me/profile')
    .set(auth)
    .send({ displayName: name, bio: `Hi, I am ${name}`, interestIds: interests.map((i) => i.id) })
    .expect(204);
  await request(h.http).post('/me/photo').set(auth).attach('file', await testImage(), 'me.png').expect(200);
  await request(h.http)
    .post('/me/date-of-birth')
    .set(auth)
    .send({ dateOfBirth: options.dob ?? '1995-04-12' })
    .expect(200);
  if (location) await request(h.http).put('/me/location').set(auth).send({ ...location, accuracy: 20 }).expect(200);
  const me = await request(h.http).post('/me/onboarding/complete').set(auth).expect(200);
  return { id: me.body.id, email, password, token, refreshToken: registered.body.refreshToken };
}

export function bearer(user: TestUser) {
  return { Authorization: `Bearer ${user.token}` };
}
