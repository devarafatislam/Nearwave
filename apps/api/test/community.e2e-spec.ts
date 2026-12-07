import request from 'supertest';
import sharp from 'sharp';
import { bearer, createHarness, offset, onboardedUser, ORIGIN, testImage, type Harness, type TestUser } from './helpers.js';
import { StorageService } from '../src/uploads/storage.service.js';

let h: Harness;
let ana: TestUser, ben: TestUser, cam: TestUser, far: TestUser;

beforeAll(async () => {
  h = await createHarness();
  ana = await onboardedUser(h, 'Ana', ORIGIN);
  ben = await onboardedUser(h, 'Ben', offset(3));
  cam = await onboardedUser(h, 'Cam', offset(6));
  far = await onboardedUser(h, 'Far', offset(80));
});

afterAll(async () => {
  await h?.close();
});

const names = (body: { items: { displayName: string }[] }) => body.items.map((item) => item.displayName);
const bodies = (body: { items: { body: string }[] }) => body.items.map((item) => item.body);

describe('profile details', () => {
  it('saves identity details and filters nearby people by them', async () => {
    await request(h.http)
      .put('/me/profile')
      .set(bearer(ben))
      .send({
        displayName: 'Ben',
        bio: 'Coffee and long walks',
        genderIdentity: 'MAN',
        orientation: 'GAY',
        position: 'VERSATILE',
        lookingFor: ['DATES', 'FRIENDS', 'DATES'],
        heightCm: 180,
        weightKg: 75,
      })
      .expect(204);

    const profile = await request(h.http).get(`/users/${ben.id}`).set(bearer(ana)).expect(200);
    expect(profile.body.details).toEqual({
      genderIdentity: 'MAN',
      orientation: 'GAY',
      position: 'VERSATILE',
      bodyType: null,
      relationshipStatus: null,
      lookingFor: ['DATES', 'FRIENDS'],
      heightCm: 180,
      weightKg: 75,
    });

    const vers = await request(h.http).get('/nearby?radiusKm=10&position=VERSATILE,TOP').set(bearer(ana)).expect(200);
    expect(names(vers.body)).toEqual(['Ben']);
    const dating = await request(h.http).get('/nearby?radiusKm=10&lookingFor=DATES').set(bearer(ana)).expect(200);
    expect(names(dating.body)).toEqual(['Ben']);
    const serious = await request(h.http).get('/nearby?radiusKm=10&lookingFor=RELATIONSHIP').set(bearer(ana)).expect(200);
    expect(names(serious.body)).toEqual([]);
    const tall = await request(h.http).get('/nearby?radiusKm=10&heightMin=185').set(bearer(ana)).expect(200);
    expect(names(tall.body)).toEqual([]);
  });

  it('rejects values outside the allowed lists and ranges', async () => {
    await request(h.http).put('/me/profile').set(bearer(ben)).send({ displayName: 'Ben', heightCm: 300 }).expect(400);
    await request(h.http).put('/me/profile').set(bearer(ben)).send({ displayName: 'Ben', position: 'ASTRONAUT' }).expect(400);
    await request(h.http).get('/nearby?position=ASTRONAUT').set(bearer(ana)).expect(400);
  });
});

describe('photo album', () => {
  it('holds up to five extra photos, and any of them can become the main photo', async () => {
    const image = await testImage();
    const add = () => request(h.http).post('/me/photos').set(bearer(cam)).attach('file', image, 'extra.png');
    for (let i = 0; i < 5; i++) await add().expect(201);
    const full = await add().expect(409);
    expect(full.body.errorCode).toBe('photo_limit');

    const album = await request(h.http).get('/me/photos').set(bearer(cam)).expect(200);
    expect(album.body).toHaveLength(6);
    expect(album.body[0]).toMatchObject({ id: 'main', isMain: true });
    const [main, first] = album.body as { id: string; url: string }[];

    const swapped = await request(h.http).post(`/me/photos/${first!.id}/main`).set(bearer(cam)).expect(200);
    expect(swapped.body[0].url.split('?')[0]).toBe(first!.url.split('?')[0]);
    expect(swapped.body[1].url.split('?')[0]).toBe(main!.url.split('?')[0]);

    // Someone else's photo id is simply not found.
    await request(h.http).delete(`/me/photos/${first!.id}`).set(bearer(ana)).expect(404);
    const after = await request(h.http).delete(`/me/photos/${first!.id}`).set(bearer(cam)).expect(200);
    expect(after.body).toHaveLength(5);

    const profile = await request(h.http).get(`/users/${cam.id}`).set(bearer(ana)).expect(200);
    expect(profile.body.photos).toHaveLength(5);
  });
});

describe('follows', () => {
  it('follows once, lists both sides and notifies the person followed', async () => {
    await request(h.http).put(`/users/${ben.id}/follow`).set(bearer(ana)).expect(200, { following: true });
    await request(h.http).put(`/users/${ben.id}/follow`).set(bearer(ana)).expect(200, { following: true });

    const following = await request(h.http).get('/me/following').set(bearer(ana)).expect(200);
    expect(following.body.map((row: { user: { id: string } }) => row.user.id)).toEqual([ben.id]);
    const followers = await request(h.http).get('/me/followers').set(bearer(ben)).expect(200);
    expect(followers.body.map((row: { user: { id: string } }) => row.user.id)).toEqual([ana.id]);
    expect(await h.prisma.notification.count({ where: { userId: ben.id, type: 'NEW_FOLLOWER' } })).toBe(1);

    const profile = await request(h.http).get(`/users/${ben.id}`).set(bearer(ana)).expect(200);
    expect(profile.body.relationship).toMatchObject({ following: true, followsMe: false });
    expect(profile.body.stats.followers).toBe(1);

    const onlyFollowed = await request(h.http).get('/nearby?radiusKm=10&following=true').set(bearer(ana)).expect(200);
    expect(names(onlyFollowed.body)).toEqual(['Ben']);
  });

  it('refuses following yourself or someone hidden, and a block removes follows both ways', async () => {
    await request(h.http).put(`/users/${ana.id}/follow`).set(bearer(ana)).expect(400);

    await request(h.http).patch('/me/privacy').set(bearer(far)).send({ discoverable: false }).expect(200);
    await request(h.http).put(`/users/${far.id}/follow`).set(bearer(ana)).expect(404);
    await request(h.http).patch('/me/privacy').set(bearer(far)).send({ discoverable: true }).expect(200);

    await request(h.http).put(`/users/${cam.id}/follow`).set(bearer(ben)).expect(200);
    await request(h.http).put(`/users/${ben.id}/follow`).set(bearer(cam)).expect(200);
    await request(h.http).put(`/users/${cam.id}/block`).set(bearer(ben)).expect(204);
    expect(await h.prisma.follow.count({ where: { OR: [{ followerId: cam.id }, { followeeId: cam.id }] } })).toBe(0);
    await request(h.http).put(`/users/${ben.id}/follow`).set(bearer(cam)).expect(404);
    await request(h.http).delete(`/users/${cam.id}/block`).set(bearer(ben)).expect(204);
  });
});

describe('moments', () => {
  let benMoment: { id: string; photos: { url: string }[] };

  it('posts a moment whose photos are re-encoded without metadata', async () => {
    const withGps = await sharp({ create: { width: 900, height: 700, channels: 3, background: '#ff7a45' } })
      .withExif({ IFD0: { Make: 'Spyphone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 46/1 50/1' } })
      .jpeg()
      .toBuffer();
    const res = await request(h.http)
      .post('/moments')
      .set(bearer(ben))
      .field('body', 'Sunset at the lake')
      .attach('photos', withGps, 'lake.jpg')
      .attach('photos', await testImage(), 'second.png')
      .expect(201);
    expect(res.body).toMatchObject({ body: 'Sunset at the lake', likeCount: 0, commentCount: 0, likedByMe: false, mine: true, author: { id: ben.id } });
    expect(res.body.photos).toHaveLength(2);
    benMoment = res.body;

    const url = new URL(res.body.photos[0].url);
    const file = await request(h.http).get(url.pathname + url.search).buffer(true).expect(200);
    const meta = await sharp(file.body as Buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
  });

  it('refuses empty moments, too many photos and files that are not images', async () => {
    const empty = await request(h.http).post('/moments').set(bearer(ben)).field('body', '   ').expect(400);
    expect(empty.body.errorCode).toBe('moment_empty');

    let tooMany = request(h.http).post('/moments').set(bearer(ben)).field('body', 'five');
    for (let i = 0; i < 5; i++) tooMany = tooMany.attach('photos', await testImage(), `p${i}.png`);
    await tooMany.expect(400);

    const fake = await request(h.http)
      .post('/moments')
      .set(bearer(ben))
      .attach('photos', Buffer.from('#!/bin/sh\necho pwned'), 'evil.jpg')
      .expect(400);
    expect(fake.body.errorCode).toBe('image_invalid');
    expect(await h.prisma.moment.count({ where: { authorId: ben.id } })).toBe(1);
  });

  it('shows moments within 50 km, newest first, without anyone’s exact position', async () => {
    await request(h.http).post('/moments').set(bearer(far)).field('body', 'Far away').expect(201);
    await request(h.http).post('/moments').set(bearer(cam)).field('body', 'Cam was here').expect(201);

    const feed = await request(h.http).get('/moments?scope=nearby').set(bearer(ana)).expect(200);
    expect(bodies(feed.body)).toEqual(['Cam was here', 'Sunset at the lake']);
    expect(feed.body.items[1].author).toMatchObject({ id: ben.id, distance: { label: '3 km' } });
    const raw = JSON.stringify(feed.body);
    for (const leaked of ['latitude', 'longitude', 'storageKey', 'email', 'dateOfBirth']) expect(raw).not.toContain(leaked);

    const page = await request(h.http).get('/moments?scope=nearby&limit=1').set(bearer(ana)).expect(200);
    expect(bodies(page.body)).toEqual(['Cam was here']);
    const next = await request(h.http).get(`/moments?scope=nearby&limit=1&before=${page.body.nextCursor}`).set(bearer(ana)).expect(200);
    expect(bodies(next.body)).toEqual(['Sunset at the lake']);
  });

  it('needs your own location for the nearby feed, but not for people you follow', async () => {
    const nomad = await onboardedUser(h, 'Nomad', null);
    const nearby = await request(h.http).get('/moments').set(bearer(nomad)).expect(409);
    expect(nearby.body.errorCode).toBe('location_required');

    await request(h.http).put(`/users/${far.id}/follow`).set(bearer(nomad)).expect(200);
    const following = await request(h.http).get('/moments?scope=following').set(bearer(nomad)).expect(200);
    expect(bodies(following.body)).toEqual(['Far away']);
  });

  it('hides moments of people who are hidden or blocked, in feeds and by id', async () => {
    const camMoment = await h.prisma.moment.findFirstOrThrow({ where: { authorId: cam.id }, select: { id: true } });

    await request(h.http).put(`/users/${ana.id}/block`).set(bearer(cam)).expect(204);
    const blocked = await request(h.http).get('/moments?scope=nearby').set(bearer(ana)).expect(200);
    expect(bodies(blocked.body)).toEqual(['Sunset at the lake']);
    await request(h.http).get(`/moments/${camMoment.id}`).set(bearer(ana)).expect(404);
    await request(h.http).get(`/users/${cam.id}/moments`).set(bearer(ana)).expect(404);
    await request(h.http).put(`/moments/${camMoment.id}/like`).set(bearer(ana)).expect(404);
    await request(h.http).delete(`/users/${ana.id}/block`).set(bearer(cam)).expect(204);

    await request(h.http).patch('/me/privacy').set(bearer(cam)).send({ discoverable: false }).expect(200);
    const hidden = await request(h.http).get('/moments?scope=nearby').set(bearer(ana)).expect(200);
    expect(bodies(hidden.body)).toEqual(['Sunset at the lake']);
    await request(h.http).get(`/moments/${camMoment.id}`).set(bearer(ana)).expect(404);
    await request(h.http).patch('/me/privacy').set(bearer(cam)).send({ discoverable: true }).expect(200);

    // Their own moments always show in their own feed.
    const own = await request(h.http).get('/moments?scope=nearby').set(bearer(cam)).expect(200);
    expect(bodies(own.body)).toContain('Cam was here');
  });

  it('counts likes and comments once and notifies the author', async () => {
    const like = () => request(h.http).put(`/moments/${benMoment.id}/like`).set(bearer(ana));
    await like().expect(200, { liked: true, likeCount: 1 });
    await like().expect(200, { liked: true, likeCount: 1 });

    const comment = await request(h.http).post(`/moments/${benMoment.id}/comments`).set(bearer(ana)).send({ body: 'Beautiful!' }).expect(201);
    expect(comment.body).toMatchObject({ body: 'Beautiful!', mine: true, canDelete: true, author: { id: ana.id } });
    await request(h.http).post(`/moments/${benMoment.id}/comments`).set(bearer(ana)).send({ body: '   ' }).expect(400);

    const moment = await request(h.http).get(`/moments/${benMoment.id}`).set(bearer(ana)).expect(200);
    expect(moment.body).toMatchObject({ likeCount: 1, commentCount: 1, likedByMe: true, mine: false });

    const types = (await h.prisma.notification.findMany({ where: { userId: ben.id }, select: { type: true } })).map((n) => n.type);
    expect(types.filter((type) => type === 'MOMENT_LIKE')).toHaveLength(1);
    expect(types).toContain('MOMENT_COMMENT');

    // The moment's author may remove comments on it; nobody else may.
    const forBen = await request(h.http).get(`/moments/${benMoment.id}/comments`).set(bearer(ben)).expect(200);
    expect(forBen.body.items[0]).toMatchObject({ body: 'Beautiful!', mine: false, canDelete: true });
    await request(h.http).delete(`/moments/${benMoment.id}/comments/${comment.body.id}`).set(bearer(cam)).expect(404);
    await request(h.http).delete(`/moments/${benMoment.id}/comments/${comment.body.id}`).set(bearer(ben)).expect(204);

    await request(h.http).delete(`/moments/${benMoment.id}/like`).set(bearer(ana)).expect(200, { liked: false, likeCount: 0 });
  });

  it('can be reported with the moment, and only its author can delete it', async () => {
    const wrong = await request(h.http)
      .post(`/users/${cam.id}/report`)
      .set(bearer(ana))
      .send({ reason: 'SPAM', details: 'Selling things', momentId: benMoment.id, alsoBlock: false })
      .expect(400);
    expect(wrong.body.errorCode).toBe('moment_invalid');
    await request(h.http)
      .post(`/users/${ben.id}/report`)
      .set(bearer(ana))
      .send({ reason: 'SPAM', details: 'Selling things', momentId: benMoment.id, alsoBlock: false })
      .expect(201);

    await request(h.http).delete(`/moments/${benMoment.id}`).set(bearer(ana)).expect(404);
    const keys = await h.prisma.momentPhoto.findMany({ where: { momentId: benMoment.id }, select: { storageKey: true } });
    await request(h.http).delete(`/moments/${benMoment.id}`).set(bearer(ben)).expect(204);
    await request(h.http).get(`/moments/${benMoment.id}`).set(bearer(ben)).expect(404);

    // The photo files are gone too, and the report survives without the moment.
    const storage = h.app.get(StorageService);
    for (const { storageKey } of keys) expect(await storage.read(storageKey)).toBeNull();
    expect(await h.prisma.userReport.count({ where: { reportedId: ben.id } })).toBe(1);
  });
});

describe('flash photos', () => {
  let conversationId: string;

  beforeAll(async () => {
    const opened = await request(h.http).post(`/users/${ben.id}/conversation`).set(bearer(ana)).expect(200);
    conversationId = opened.body.conversationId;
    await request(h.http).post(`/conversations/${conversationId}/messages`).set(bearer(ana)).send({ body: 'Hi Ben!', clientId: 'flash-hello-01' }).expect(201);
  });

  const sendFlash = async (clientId: string) =>
    request(h.http)
      .post(`/conversations/${conversationId}/images`)
      .set(bearer(ana))
      .field('clientId', clientId)
      .field('viewOnce', 'true')
      .attach('file', await testImage(), 'flash.png')
      .expect(201);
  const open = (user: TestUser, messageId: string) =>
    request(h.http).post(`/conversations/${conversationId}/messages/${messageId}/open`).set(bearer(user));

  it('is never given out as a URL, and opens once for the recipient only', async () => {
    const sent = await sendFlash('flash-msg-0001');
    expect(sent.body).toMatchObject({ kind: 'IMAGE', viewOnce: true, opened: false, image: null });

    const listed = await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(ben)).expect(200);
    expect(listed.body.items.find((m: { id: string }) => m.id === sent.body.id)).toMatchObject({ viewOnce: true, opened: false, image: null });
    expect(JSON.stringify(listed.body)).not.toContain('/media/chat/');
    const { storageKey } = await h.prisma.messageAttachment.findFirstOrThrow({ where: { messageId: sent.body.id } });

    const own = await open(ana, sent.body.id).expect(403);
    expect(own.body.errorCode).toBe('flash_own');
    await open(cam, sent.body.id).expect(404);

    const opened = await open(ben, sent.body.id).expect(200);
    expect(opened.headers['cache-control']).toBe('no-store');
    expect((await sharp(Buffer.from(opened.body.data, 'base64')).metadata()).format).toBe('webp');

    const again = await open(ben, sent.body.id).expect(410);
    expect(again.body.errorCode).toBe('flash_opened');
    expect(await h.app.get(StorageService).read(storageKey)).toBeNull();

    const after = await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(ben)).expect(200);
    expect(after.body.items.find((m: { id: string }) => m.id === sent.body.id)).toMatchObject({ opened: true, image: null });
  });

  it('gives the photo to only one of two simultaneous opens', async () => {
    const sent = await sendFlash('flash-msg-0002');
    const results = await Promise.all([open(ben, sent.body.id), open(ben, sent.body.id)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 410]);
  });

  it('tells the sender it was opened only while both share read receipts', async () => {
    const sent = await sendFlash('flash-msg-0003');
    await open(ben, sent.body.id).expect(200);
    const opened = (body: { items: { id: string; opened: boolean }[] }) => body.items.find((m) => m.id === sent.body.id)?.opened;

    const shared = await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(ana)).expect(200);
    expect(opened(shared.body)).toBe(true);
    await request(h.http).patch('/me/privacy').set(bearer(ben)).send({ showReadReceipts: false }).expect(200);
    const privateReceipts = await request(h.http).get(`/conversations/${conversationId}/messages`).set(bearer(ana)).expect(200);
    expect(opened(privateReceipts.body)).toBe(false);
    await request(h.http).patch('/me/privacy').set(bearer(ben)).send({ showReadReceipts: true }).expect(200);
  });
});
