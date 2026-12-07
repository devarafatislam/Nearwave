import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { bearer, createHarness, offset, onboardedUser, ORIGIN, testImage, type Harness, type TestUser } from './helpers.js';

let h: Harness;
let owner: TestUser, fan: TestUser, stranger: TestUser, admin: TestUser;

beforeAll(async () => {
  h = await createHarness();
  owner = await onboardedUser(h, 'Owen', ORIGIN);
  fan = await onboardedUser(h, 'Finn', offset(2));
  stranger = await onboardedUser(h, 'Sam', offset(4));
  admin = await onboardedUser(h, 'Ada', offset(5));
});

afterAll(async () => {
  await h?.close();
});

/** Fetches a signed media URL from the test server (local storage driver). */
const fetchMedia = (url: string) => {
  const parsed = new URL(url);
  return request(h.http).get(parsed.pathname + parsed.search).buffer(true);
};

describe('private album', () => {
  let photoIds: string[] = [];

  it('holds up to 12 photos, re-encoded without metadata', async () => {
    const withGps = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#aa3366' } })
      .withExif({ IFD0: { Make: 'Spyphone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 46/1 50/1' } })
      .jpeg()
      .toBuffer();
    await request(h.http).post('/me/private-photos').set(bearer(owner)).attach('file', withGps, 'a.jpg').expect(201);
    const added = await request(h.http).post('/me/private-photos').set(bearer(owner)).attach('file', await testImage(), 'b.png').expect(201);
    expect(added.body).toHaveLength(2);
    photoIds = added.body.map((p: { id: string }) => p.id);

    const file = await fetchMedia(added.body[0].url).expect(200);
    const meta = await sharp(file.body as Buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
    expect(added.body[0].preview).toMatch(/^data:image\/webp;base64,/);

    // Fill the album up to the limit, then one more is refused.
    await h.prisma.privatePhoto.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        userId: owner.id,
        storageKey: `private/${owner.id}/${randomUUID()}.webp`,
        preview: 'data:image/webp;base64,AAAA',
        width: 10,
        height: 10,
        position: 10 + i,
      })),
    });
    const full = await request(h.http).post('/me/private-photos').set(bearer(owner)).attach('file', await testImage(), 'c.png').expect(409);
    expect(full.body.errorCode).toBe('photo_limit');
    await h.prisma.privatePhoto.deleteMany({ where: { userId: owner.id, id: { notIn: photoIds } } });
  });

  it('shows others blurred previews only, never a link, until the owner says yes', async () => {
    const locked = await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200);
    expect(locked.body).toMatchObject({ count: 2, access: 'none' });
    expect(locked.body.photos.every((p: { url: string | null; preview: string }) => p.url === null && p.preview.startsWith('data:'))).toBe(true);
    expect(JSON.stringify(locked.body)).not.toContain('/media/');
    const profile = await request(h.http).get(`/users/${owner.id}`).set(bearer(fan)).expect(200);
    expect(profile.body.privateAlbum).toMatchObject({ count: 2, access: 'none' });
    expect(profile.body.privateAlbum.previews).toHaveLength(2);

    const asked = await request(h.http).post(`/users/${owner.id}/private-album/request`).set(bearer(fan)).expect(200);
    expect(asked.body.access).toBe('pending');
    // Asking again changes nothing and does not notify the owner twice.
    await request(h.http).post(`/users/${owner.id}/private-album/request`).set(bearer(fan)).expect(200);

    const badges = await request(h.http).get('/me/badges').set(bearer(owner)).expect(200);
    expect(badges.body.albumRequests).toBe(1);
    const viewers = await request(h.http).get('/me/private-album/viewers').set(bearer(owner)).expect(200);
    expect(viewers.body.requests.map((r: { user: { id: string } }) => r.user.id)).toEqual([fan.id]);
    const notifications = await request(h.http).get('/me/notifications').set(bearer(owner)).expect(200);
    expect(notifications.body.items.filter((n: { type: string }) => n.type === 'ALBUM_ACCESS_REQUEST')).toHaveLength(1);

    // Still pending: still no links.
    const pending = await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200);
    expect(pending.body.access).toBe('pending');
    expect(pending.body.photos.every((p: { url: string | null }) => p.url === null)).toBe(true);

    await request(h.http).post(`/me/private-album/viewers/${fan.id}`).set(bearer(owner)).expect(200);
    const open = await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200);
    expect(open.body.access).toBe('granted');
    await fetchMedia(open.body.photos[0].url).expect(200);
    const fanNotes = await request(h.http).get('/me/notifications').set(bearer(fan)).expect(200);
    expect(fanNotes.body.items[0]).toMatchObject({ type: 'ALBUM_ACCESS_GRANTED', actor: { id: owner.id } });

    // Someone else still sees nothing.
    const other = await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(stranger)).expect(200);
    expect(other.body.access).toBe('none');
    expect(other.body.photos.every((p: { url: string | null }) => p.url === null)).toBe(true);
  });

  it('takes access back on demand, with a cool-down before asking again', async () => {
    await request(h.http).delete(`/me/private-album/viewers/${fan.id}`).set(bearer(owner)).expect(204);
    const closed = await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200);
    expect(closed.body.access).toBe('none');
    expect(closed.body.photos.every((p: { url: string | null }) => p.url === null)).toBe(true);
    const again = await request(h.http).post(`/users/${owner.id}/private-album/request`).set(bearer(fan)).expect(403);
    expect(again.body.errorCode).toBe('album_request_cooldown');

    // The owner can share it unasked at any time.
    await request(h.http).post(`/me/private-album/viewers/${fan.id}`).set(bearer(owner)).expect(200);
    expect((await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200)).body.access).toBe('granted');
  });

  it('is gone for both sides after a block, and access does not come back with an unblock', async () => {
    await request(h.http).put(`/users/${owner.id}/block`).set(bearer(fan)).expect(204);
    await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(404);
    await request(h.http).post(`/users/${owner.id}/private-album/request`).set(bearer(fan)).expect(404);
    await request(h.http).post(`/me/private-album/viewers/${fan.id}`).set(bearer(owner)).expect(404);
    await request(h.http).delete(`/users/${owner.id}/block`).set(bearer(fan)).expect(204);
    expect((await request(h.http).get(`/users/${owner.id}/private-album`).set(bearer(fan)).expect(200)).body.access).toBe('none');
  });

  it('reorders and deletes photos, files included', async () => {
    const reversed = [...photoIds].reverse();
    const ordered = await request(h.http).put('/me/private-photos/order').set(bearer(owner)).send({ ids: reversed }).expect(200);
    expect(ordered.body.map((p: { id: string }) => p.id)).toEqual(reversed);
    const bad = await request(h.http).put('/me/private-photos/order').set(bearer(owner)).send({ ids: [photoIds[0]] }).expect(400);
    expect(bad.body.errorCode).toBe('order_invalid');

    const before = await request(h.http).get('/me/private-photos').set(bearer(owner)).expect(200);
    const target = before.body.find((p: { id: string }) => p.id === photoIds[0]);
    await request(h.http).delete(`/me/private-photos/${photoIds[0]}`).set(bearer(owner)).expect(200);
    await fetchMedia(target.url).expect(404);
    await request(h.http).delete(`/me/private-photos/${photoIds[1]}`).set(bearer(fan)).expect(404);
  });
});

describe('admin panel', () => {
  let conversationId: string;

  beforeAll(async () => {
    const opened = await request(h.http).post(`/users/${stranger.id}/conversation`).set(bearer(fan)).expect(200);
    conversationId = opened.body.conversationId;
    await request(h.http)
      .post(`/conversations/${conversationId}/messages`)
      .set(bearer(fan))
      .send({ body: 'Evidence message', clientId: 'admin-test-0001' })
      .expect(201);
  });

  it('is for administrators only', async () => {
    await request(h.http).get('/admin/users').set(bearer(admin)).expect(403);
    await request(h.http).get(`/admin/users/${fan.id}`).set(bearer(admin)).expect(403);
    await h.prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    const stats = await request(h.http).get('/admin/stats').set(bearer(admin)).expect(200);
    expect(stats.body.users).toBe(4);
  });

  it('finds members and shows their whole account, private photos and chats included, without coordinates', async () => {
    const found = await request(h.http).get('/admin/users?q=owen').set(bearer(admin)).expect(200);
    expect(found.body.items.map((u: { id: string }) => u.id)).toEqual([owner.id]);

    const detail = await request(h.http).get(`/admin/users/${owner.id}`).set(bearer(admin)).expect(200);
    expect(detail.body.account).toMatchObject({ id: owner.id, email: owner.email, status: 'ACTIVE' });
    expect(detail.body.privatePhotos).toHaveLength(1);
    await fetchMedia(detail.body.privatePhotos[0].url).expect(200);
    expect(detail.body.location).toMatchObject({ sharing: true });
    const raw = JSON.stringify(detail.body);
    expect(raw).not.toMatch(/latitude|longitude|passwordHash/i);

    const conversations = await request(h.http).get(`/admin/users/${fan.id}/conversations`).set(bearer(admin)).expect(200);
    expect(conversations.body[0]).toMatchObject({ id: conversationId, partner: { id: stranger.id } });
    const messages = await request(h.http).get(`/admin/conversations/${conversationId}/messages`).set(bearer(admin)).expect(200);
    expect(messages.body.items.map((m: { body: string }) => m.body)).toEqual(['Evidence message']);

    // Every look is on the record.
    const audit = await request(h.http).get(`/admin/audit?userId=${fan.id}`).set(bearer(admin)).expect(200);
    expect(audit.body.items.map((e: { action: string }) => e.action)).toEqual(['VIEW_CONVERSATION', 'VIEW_CONVERSATIONS']);
  });

  it('suspends for a number of days, bans for good and reinstates', async () => {
    await request(h.http).post(`/admin/users/${admin.id}/suspend`).set(bearer(admin)).send({ reason: 'Testing myself' }).expect(400);
    await request(h.http).post(`/admin/users/${stranger.id}/suspend`).set(bearer(admin)).send({ days: 7, reason: 'x' }).expect(400);

    const suspended = await request(h.http).post(`/admin/users/${stranger.id}/suspend`).set(bearer(admin)).send({ days: 7, reason: 'Spam' }).expect(200);
    expect(suspended.body.status).toBe('SUSPENDED');
    const denied = await request(h.http).get('/conversations').set(bearer(stranger)).expect(403);
    expect(denied.body.errorCode).toBe('account_suspended');
    // Their refresh tokens are gone: the app cannot quietly sign back in.
    await request(h.http).post('/auth/refresh').send({ refreshToken: stranger.refreshToken }).expect(401);
    // ...and the admin view no longer counts them as signed in.
    const detail = await request(h.http).get(`/admin/users/${stranger.id}`).set(bearer(admin)).expect(200);
    expect(detail.body.account.activeSessions).toBe(0);

    await request(h.http).post(`/admin/users/${stranger.id}/reinstate`).set(bearer(admin)).send({ reason: 'Appeal accepted' }).expect(200);
    await request(h.http).get('/conversations').set(bearer(stranger)).expect(200);

    await request(h.http).post(`/admin/users/${stranger.id}/ban`).set(bearer(admin)).send({ reason: 'Repeated abuse' }).expect(200);
    const login = await request(h.http).post('/auth/login').send({ email: stranger.email, password: stranger.password }).expect(403);
    expect(login.body.errorCode).toBe('account_banned');

    const audit = await request(h.http).get(`/admin/audit?userId=${stranger.id}`).set(bearer(admin)).expect(200);
    // Newest first; the oldest entry is the admin reading the conversation they were in.
    expect(audit.body.items.map((e: { action: string }) => e.action)).toEqual(['BAN', 'REINSTATE', 'VIEW_USER', 'SUSPEND', 'VIEW_CONVERSATION']);
  });

  it('takes down a single photo', async () => {
    const [photo] = await h.prisma.privatePhoto.findMany({ where: { userId: owner.id } });
    await request(h.http).delete(`/admin/users/${owner.id}/media/private-photo/${photo!.id}`).set(bearer(admin)).send({ reason: 'Not allowed' }).expect(204);
    expect(await h.prisma.privatePhoto.count({ where: { userId: owner.id } })).toBe(0);
    await request(h.http).delete(`/admin/users/${owner.id}/media/private-photo/${photo!.id}`).set(bearer(admin)).send({ reason: 'Not allowed' }).expect(404);
  });
});
