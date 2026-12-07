import request from 'supertest';
import sharp from 'sharp';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { bearer, codeFor, createHarness, offset, onboardedUser, ORIGIN, type Harness, type TestUser } from './helpers.js';

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

describe('authentication', () => {
  it('answers the web build CORS preflight, so the browser app can sign in', async () => {
    const origin = 'http://localhost:8081';
    const preflight = await request(h.http)
      .options('/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization')
      .expect(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    expect(preflight.headers['access-control-allow-headers']).toMatch(/authorization/i);

    const login = await request(h.http).post('/auth/login').set('Origin', origin).send({ email: 'nobody@test.nearwave.dev', password: 'Password123' });
    expect(login.status).toBe(401);
    expect(login.headers['access-control-allow-origin']).toBe(origin);
  });

  it('rejects anonymous calls and keeps unverified accounts out of discovery', async () => {
    await request(h.http).get('/nearby').expect(401);

    const email = 'fresh@test.nearwave.dev';
    const reg = await request(h.http).post('/auth/register').send({ email, password: 'Password123', acceptTerms: true }).expect(201);
    const auth = { Authorization: `Bearer ${reg.body.accessToken}` };

    const me = await request(h.http).get('/me').set(auth).expect(200);
    expect(me.body).toMatchObject({ email, emailVerified: false, onboarded: false });
    expect(me.body).not.toHaveProperty('passwordHash');

    const nearby = await request(h.http).get('/nearby').set(auth).expect(403);
    expect(nearby.body.errorCode).toBe('email_unverified');

    await request(h.http).post('/auth/email/verify').set(auth).send({ code: '000000' }).expect(400);
    await request(h.http).post('/auth/email/verify').set(auth).send({ code: await codeFor(h, email) }).expect(204);
    const stillBlocked = await request(h.http).get('/nearby').set(auth).expect(403);
    expect(stillBlocked.body.errorCode).toBe('onboarding_incomplete');
  });

  it('requires accepting the terms and a strong enough password', async () => {
    await request(h.http).post('/auth/register').send({ email: 'x@test.nearwave.dev', password: 'Password123', acceptTerms: false }).expect(400);
    await request(h.http).post('/auth/register').send({ email: 'y@test.nearwave.dev', password: 'short', acceptTerms: true }).expect(400);
  });

  it('answers a wrong password exactly like an unknown email', async () => {
    const user = await onboardedUser(h, 'Lena', null);
    const wrong = await request(h.http).post('/auth/login').send({ email: user.email, password: 'Nope12345' }).expect(401);
    const unknown = await request(h.http).post('/auth/login').send({ email: 'ghost@test.nearwave.dev', password: 'Nope12345' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
    await request(h.http).post('/auth/login').send({ email: user.email.toUpperCase(), password: user.password }).expect(200);
  });

  it('rotates refresh tokens and revokes the family when one is reused', async () => {
    const user = await onboardedUser(h, 'Rota', null);
    const first = await request(h.http).post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    expect(first.body.refreshToken).not.toBe(user.refreshToken);
    // Replaying the spent token looks like theft: it fails and kills the newer token too.
    await request(h.http).post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    await request(h.http).post('/auth/refresh').send({ refreshToken: first.body.refreshToken }).expect(401);
  });

  it('resets a password with an emailed code and signs out every device', async () => {
    const user = await onboardedUser(h, 'Reset', null);
    await request(h.http).post('/auth/password/forgot').send({ email: user.email }).expect(202);
    // Unknown emails get the identical answer.
    const unknown = await request(h.http).post('/auth/password/forgot').send({ email: 'nobody@test.nearwave.dev' }).expect(202);
    expect(unknown.body.message).toMatch(/If an account exists/);

    h.codes.delete(user.email);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const code = await codeFor(h, user.email);
    await request(h.http).post('/auth/password/reset').send({ email: user.email, code, password: 'NewPassword456' }).expect(204);
    await request(h.http).post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    await request(h.http).post('/auth/login').send({ email: user.email, password: 'NewPassword456' }).expect(200);
  });
});

describe('adults only', () => {
  it('refuses under-18s and locks the account', async () => {
    const email = 'teen@test.nearwave.dev';
    const reg = await request(h.http).post('/auth/register').send({ email, password: 'Password123', acceptTerms: true }).expect(201);
    const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
    await request(h.http).post('/auth/email/verify').set(auth).send({ code: await codeFor(h, email) }).expect(204);

    const year = new Date().getUTCFullYear() - 16;
    const res = await request(h.http).post('/me/date-of-birth').set(auth).send({ dateOfBirth: `${year}-01-01` }).expect(403);
    expect(res.body.errorCode).toBe('underage');

    const me = await request(h.http).get('/me').set(auth).expect(200);
    expect(me.body.status).toBe('SUSPENDED');
    const blocked = await request(h.http).put('/me/location').set(auth).send(ORIGIN).expect(403);
    expect(blocked.body.errorCode).toBe('account_suspended');
  });

  it('accepts a date of birth only once', async () => {
    const user = await onboardedUser(h, 'Once', null);
    const res = await request(h.http).post('/me/date-of-birth').set(bearer(user)).send({ dateOfBirth: '1990-01-01' }).expect(409);
    expect(res.body.errorCode).toBe('dob_already_set');
  });
});

describe('nearby discovery', () => {
  let alice: TestUser, bob: TestUser, cara: TestUser, dan: TestUser, hana: TestUser;

  beforeAll(async () => {
    alice = await onboardedUser(h, 'Alice', ORIGIN);
    bob = await onboardedUser(h, 'Bob', offset(2.2));
    cara = await onboardedUser(h, 'Cara', offset(7.6), { interestSlugs: ['photography'] });
    dan = await onboardedUser(h, 'Dan', offset(31));
    hana = await onboardedUser(h, 'Hana', offset(0.5));
    await request(h.http).patch('/me/privacy').set(bearer(hana)).send({ discoverable: false }).expect(200);
  });

  const names = (body: { items: { displayName: string }[] }) => body.items.map((item) => item.displayName);

  it('lists the nearest people first within the radius, without exact positions', async () => {
    const res = await request(h.http).get('/nearby?radiusKm=10').set(bearer(alice)).expect(200);
    expect(names(res.body)).toEqual(['Bob', 'Cara']);
    expect(res.body.items[0].distance).toEqual({ km: 2, label: '2 km' });
    expect(res.body.items[1].distance).toEqual({ km: 8, label: '8 km' });

    const raw = JSON.stringify(res.body);
    for (const leaked of ['latitude', 'longitude', 'distance_m', 'email', 'dateOfBirth', 'photoKey']) {
      expect(raw).not.toContain(leaked);
    }
    expect(res.body.items[0]).toMatchObject({ age: expect.any(Number), online: false, photoUrl: expect.stringContaining('/media/avatars/') });
  });

  it('widens with the radius and filters by interest and text', async () => {
    const wide = await request(h.http).get('/nearby?radiusKm=50').set(bearer(alice)).expect(200);
    expect(names(wide.body)).toEqual(['Bob', 'Cara', 'Dan']);
    const photo = await request(h.http).get('/nearby?radiusKm=50&interest=photography').set(bearer(alice)).expect(200);
    expect(names(photo.body)).toEqual(['Cara']);
    const search = await request(h.http).get('/discover/search?q=dan').set(bearer(alice)).expect(200);
    expect(names(search.body)).toEqual(['Dan']);
    await request(h.http).get('/nearby?radiusKm=7').set(bearer(alice)).expect(400);
  });

  it('never shows people who are hidden, and hides their profile from strangers', async () => {
    const res = await request(h.http).get('/nearby?radiusKm=50').set(bearer(alice)).expect(200);
    expect(names(res.body)).not.toContain('Hana');
    await request(h.http).get(`/users/${hana.id}`).set(bearer(alice)).expect(404);
  });

  it('respects a hidden distance and age', async () => {
    await request(h.http).patch('/me/privacy').set(bearer(bob)).send({ showDistance: false, showAge: false }).expect(200);
    const res = await request(h.http).get('/nearby?radiusKm=10').set(bearer(alice)).expect(200);
    expect(res.body.items[0]).toMatchObject({ displayName: 'Bob', distance: null, age: null });
    await request(h.http).patch('/me/privacy').set(bearer(bob)).send({ showDistance: true, showAge: true }).expect(200);
  });

  it('removes blocked people in both directions', async () => {
    await request(h.http).put(`/users/${alice.id}/block`).set(bearer(bob)).expect(204);
    const forAlice = await request(h.http).get('/nearby?radiusKm=50').set(bearer(alice)).expect(200);
    const forBob = await request(h.http).get('/nearby?radiusKm=50').set(bearer(bob)).expect(200);
    expect(names(forAlice.body)).not.toContain('Bob');
    expect(names(forBob.body)).not.toContain('Alice');
    await request(h.http).get(`/users/${bob.id}`).set(bearer(alice)).expect(404);

    const blocks = await request(h.http).get('/me/blocks').set(bearer(bob)).expect(200);
    expect(blocks.body.map((b: { user: { id: string } }) => b.user.id)).toEqual([alice.id]);
    await request(h.http).delete(`/users/${alice.id}/block`).set(bearer(bob)).expect(204);
  });

  it('requires sharing your own location, and pausing removes you at once', async () => {
    await request(h.http).delete('/me/location').set(bearer(dan)).expect(200);
    const res = await request(h.http).get('/nearby').set(bearer(dan)).expect(409);
    expect(res.body.errorCode).toBe('location_required');
    const wide = await request(h.http).get('/nearby?radiusKm=50').set(bearer(alice)).expect(200);
    expect(names(wide.body)).not.toContain('Dan');
    await request(h.http).put('/me/location').set(bearer(dan)).send(offset(31)).expect(200);
  });

  it('rejects unusable GPS fixes', async () => {
    const res = await request(h.http).put('/me/location').set(bearer(alice)).send({ ...ORIGIN, accuracy: 5000 }).expect(400);
    expect(res.body.errorCode).toBe('location_inaccurate');
    await request(h.http).put('/me/location').set(bearer(alice)).send({ latitude: 91, longitude: 0 }).expect(400);
  });

  it('records reciprocal profile visits and one wave a day', async () => {
    const profile = await request(h.http).get(`/users/${bob.id}`).set(bearer(alice)).expect(200);
    expect(profile.body).toMatchObject({ displayName: 'Bob', distance: { label: '2 km' }, relationship: { canMessage: true } });
    expect(profile.body.interests.length).toBeGreaterThan(0);

    const visitors = await request(h.http).get('/me/visitors').set(bearer(bob)).expect(200);
    expect(visitors.body.map((v: { user: { id: string } }) => v.user.id)).toContain(alice.id);

    await request(h.http).post(`/users/${bob.id}/wave`).set(bearer(alice)).expect(200);
    const again = await request(h.http).post(`/users/${bob.id}/wave`).set(bearer(alice)).expect(409);
    expect(again.body.errorCode).toBe('already_waved');
    const waves = await request(h.http).get('/me/waves').set(bearer(bob)).expect(200);
    expect(waves.body[0].user.id).toBe(alice.id);
  });

  describe('messaging', () => {
    let conversationId: string;

    it('sends the first message straight away: there are no requests to accept', async () => {
      const opened = await request(h.http).post(`/users/${bob.id}/conversation`).set(bearer(alice)).expect(200);
      conversationId = opened.body.conversationId;
      // Either side opening it again gets the same conversation.
      const again = await request(h.http).post(`/users/${alice.id}/conversation`).set(bearer(bob)).expect(200);
      expect(again.body.conversationId).toBe(conversationId);
      await request(h.http).post(`/users/${alice.id}/conversation`).set(bearer(alice)).expect(400);

      // Opened but empty: in neither list until something is sent.
      expect((await request(h.http).get('/conversations').set(bearer(bob)).expect(200)).body.items).toEqual([]);
      await request(h.http)
        .post(`/conversations/${conversationId}/messages`)
        .set(bearer(alice))
        .send({ body: 'Hey Bob, coffee nearby?', clientId: 'first-msg-0001' })
        .expect(201);
      const messages = await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(bob)).expect(200);
      expect(messages.body.items.map((m: { body: string }) => m.body)).toEqual(['Hey Bob, coffee nearby?']);

      const profile = await request(h.http).get(`/users/${bob.id}`).set(bearer(alice)).expect(200);
      expect(profile.body.relationship).toMatchObject({ conversationId, canMessage: true });
      expect(profile.body.relationship.request).toBeUndefined();
    });

    it('delivers messages in real time to the other member', async () => {
      const port = (h.http.address() as AddressInfo).port;
      const socket: Socket = io(`http://127.0.0.1:${port}`, { auth: { token: bob.token }, transports: ['websocket'] });
      await new Promise<void>((resolve, reject) => {
        socket.on('connect', () => resolve());
        socket.on('connect_error', reject);
      });
      const received = new Promise<{ message: { body: string } }>((resolve) => socket.on('message:new', resolve));

      const sent = await request(h.http)
        .post(`/conversations/${conversationId}/messages`)
        .set(bearer(alice))
        .send({ body: 'See you at 5?', clientId: 'client-msg-0001' })
        .expect(201);
      expect((await received).message.body).toBe('See you at 5?');
      socket.disconnect();

      // A retried send with the same clientId does not duplicate the message.
      const retry = await request(h.http)
        .post(`/conversations/${conversationId}/messages`)
        .set(bearer(alice))
        .send({ body: 'See you at 5?', clientId: 'client-msg-0001' })
        .expect(201);
      expect(retry.body.id).toBe(sent.body.id);
    });

    it('refuses sockets without a valid token', async () => {
      const port = (h.http.address() as AddressInfo).port;
      const socket = io(`http://127.0.0.1:${port}`, { auth: { token: 'forged' }, transports: ['websocket'], reconnection: false });
      const error = await new Promise<Error>((resolve) => socket.on('connect_error', resolve));
      expect(error.message).toBe('unauthorized');
      socket.disconnect();
    });

    it('tracks unread counts and read receipts', async () => {
      const badges = await request(h.http).get('/me/badges').set(bearer(bob)).expect(200);
      expect(badges.body.messages).toBe(2);
      const convs = await request(h.http).get('/conversations').set(bearer(bob)).expect(200);
      expect(convs.body.items[0]).toMatchObject({ id: conversationId, unreadCount: 2, user: { id: alice.id } });

      await request(h.http).post(`/conversations/${conversationId}/read`).set(bearer(bob)).expect(200);
      const after = await request(h.http).get('/me/badges').set(bearer(bob)).expect(200);
      expect(after.body.messages).toBe(0);
      const view = await request(h.http).get(`/conversations/${conversationId}`).set(bearer(alice)).expect(200);
      expect(view.body.partnerLastReadAt).not.toBeNull();
    });

    it('keeps outsiders out of the conversation', async () => {
      await request(h.http).get(`/conversations/${conversationId}`).set(bearer(cara)).expect(404);
      await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(cara)).expect(404);
      await request(h.http)
        .post(`/conversations/${conversationId}/messages`)
        .set(bearer(cara))
        .send({ body: 'let me in', clientId: 'intruder-0001' })
        .expect(404);
    });

    it('stops all messaging while blocked, both ways', async () => {
      await request(h.http).put(`/users/${bob.id}/block`).set(bearer(alice)).expect(204);
      await request(h.http)
        .post(`/conversations/${conversationId}/messages`)
        .set(bearer(bob))
        .send({ body: 'hello?', clientId: 'blocked-msg-01' })
        .expect(404);
      const list = await request(h.http).get('/conversations').set(bearer(bob)).expect(200);
      expect(list.body.items).toEqual([]);
      await request(h.http).delete(`/users/${bob.id}/block`).set(bearer(alice)).expect(204);
      const back = await request(h.http).get('/conversations').set(bearer(bob)).expect(200);
      expect(back.body.items).toHaveLength(1);
    });

    it('sends images with metadata (including GPS) stripped', async () => {
      const withGps = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#3366ff' } })
        .withExif({ IFD0: { Make: 'Spyphone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 46/1 50/1' } })
        .jpeg()
        .toBuffer();
      expect((await sharp(withGps).metadata()).exif).toBeDefined();

      const res = await request(h.http)
        .post(`/conversations/${conversationId}/images`)
        .set(bearer(alice))
        .field('clientId', 'image-msg-0001')
        .attach('file', withGps, 'photo.jpg')
        .expect(201);
      expect(res.body.kind).toBe('IMAGE');

      const url = new URL(res.body.image.url);
      const file = await request(h.http).get(url.pathname + url.search).buffer(true).expect(200);
      const meta = await sharp(file.body as Buffer).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();

      // Tampered or unsigned URLs are refused.
      await request(h.http).get(url.pathname + '?e=9999999999999&s=forged').expect(404);
      const notImage = await request(h.http)
        .post(`/conversations/${conversationId}/images`)
        .set(bearer(alice))
        .field('clientId', 'image-msg-0002')
        .attach('file', Buffer.from('#!/bin/sh\necho pwned'), 'evil.jpg')
        .expect(400);
      expect(notImage.body.errorCode).toBe('image_invalid');
    });

    it('lets members choose who may start a conversation, enforced on the server', async () => {
      await request(h.http).patch('/me/privacy').set(bearer(dan)).send({ whoCanMessage: 'NOBODY' }).expect(200);
      const closed = await request(h.http).post(`/users/${dan.id}/conversation`).set(bearer(cara)).expect(403);
      expect(closed.body.errorCode).toBe('messages_closed');
      const profile = await request(h.http).get(`/users/${dan.id}`).set(bearer(cara)).expect(200);
      expect(profile.body.relationship.canMessage).toBe(false);

      await request(h.http).patch('/me/privacy').set(bearer(dan)).send({ whoCanMessage: 'VERIFIED_ONLY' }).expect(200);
      const verified = await request(h.http).post(`/users/${dan.id}/conversation`).set(bearer(cara)).expect(403);
      expect(verified.body.errorCode).toBe('verified_only');
      await request(h.http).patch('/me/privacy').set(bearer(dan)).send({ whoCanMessage: 'EVERYONE' }).expect(200);

      // Never across a block, whoever blocked whom.
      await request(h.http).put(`/users/${cara.id}/block`).set(bearer(dan)).expect(204);
      await request(h.http).post(`/users/${dan.id}/conversation`).set(bearer(cara)).expect(404);
      await request(h.http).delete(`/users/${cara.id}/block`).set(bearer(dan)).expect(204);

      // A daily limit on new conversations keeps mass messaging out.
      const limit = Number(process.env.NEW_CHATS_PER_DAY ?? 50);
      await h.prisma.conversation.createMany({
        data: Array.from({ length: limit }, (_, i) => ({ pairKey: `limit-test-${i}`, startedById: cara.id })),
      });
      const limited = await request(h.http).post(`/users/${dan.id}/conversation`).set(bearer(cara)).expect(429);
      expect(limited.body.errorCode).toBe('chat_limit');
      await h.prisma.conversation.deleteMany({ where: { pairKey: { startsWith: 'limit-test-' } } });
      await request(h.http).post(`/users/${dan.id}/conversation`).set(bearer(cara)).expect(200);
    });
  });

  describe('safety', () => {
    it('lets moderators act on reports; suspended users lose access immediately', async () => {
      const report = await request(h.http)
        .post(`/users/${dan.id}/report`)
        .set(bearer(cara))
        .send({ reason: 'SPAM', details: 'Sends links', alsoBlock: false })
        .expect(201);
      await request(h.http).get('/admin/reports').set(bearer(cara)).expect(403);

      await h.prisma.user.update({ where: { id: alice.id }, data: { role: 'ADMIN' } });
      const open = await request(h.http).get('/admin/reports').set(bearer(alice)).expect(200);
      expect(open.body.map((r: { id: string }) => r.id)).toContain(report.body.id);

      await request(h.http)
        .post(`/admin/reports/${report.body.id}/resolve`)
        .set(bearer(alice))
        .send({ action: 'SUSPEND', note: 'Confirmed spam', days: 3 })
        .expect(204);
      const denied = await request(h.http).get('/nearby').set(bearer(dan)).expect(403);
      expect(denied.body.errorCode).toBe('account_suspended');
      const me = await request(h.http).get('/me').set(bearer(dan)).expect(200);
      expect(me.body.status).toBe('SUSPENDED');
      expect(new Date(me.body.suspendedUntil).getTime()).toBeGreaterThan(Date.now() + 2 * 24 * 3600 * 1000);
      const wide = await request(h.http).get('/nearby?radiusKm=50').set(bearer(alice)).expect(200);
      expect(names(wide.body)).not.toContain('Dan');
      const audit = await request(h.http).get(`/admin/audit?userId=${dan.id}`).set(bearer(alice)).expect(200);
      expect(audit.body.items.map((e: { action: string }) => e.action)).toEqual(['RESOLVE_REPORT', 'SUSPEND']);

      // A temporary suspension ends by itself: the next request after it runs out reactivates the account.
      await h.prisma.user.update({ where: { id: dan.id }, data: { suspendedUntil: new Date(Date.now() - 1000) } });
      await request(h.http).get('/nearby').set(bearer(dan)).expect(200);
      expect((await h.prisma.user.findUniqueOrThrow({ where: { id: dan.id } })).status).toBe('ACTIVE');
    });

    it('deletes an account and everything in it', async () => {
      await request(h.http).delete('/me').set(bearer(cara)).send({ password: 'wrong-password' }).expect(403);
      await request(h.http).delete('/me').set(bearer(cara)).send({ password: cara.password }).expect(204);
      await request(h.http).post('/auth/login').send({ email: cara.email, password: cara.password }).expect(401);
      expect(await h.prisma.userLocation.count({ where: { userId: cara.id } })).toBe(0);
      expect(await h.prisma.message.count({ where: { senderId: cara.id } })).toBe(0);
      await request(h.http).get('/me').set(bearer(cara)).expect(401);
    });
  });
});
