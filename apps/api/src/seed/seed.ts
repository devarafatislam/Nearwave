/**
 * Seeds reference data, and optionally a demo community for local development.
 *
 *   npm run db:seed                                  # interests only (safe in every environment)
 *   npm run db:seed -- --demo 23.7808 90.4067       # + 24 demo members around that latitude/longitude,
 *                                                    #   with profile details, follows and moments
 *
 * Demo users all use the password "NearwaveDemo1" and emails demo01@nearwave.dev … demo24@nearwave.dev.
 * The demo flag is refused when NODE_ENV=production.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PasswordHasher } from '@nestjs/authentication';
import sharp from 'sharp';
import { PrismaClient, type BodyType, type GenderIdentity, type LookingFor, type Orientation, type Position, type RelationshipStatus } from '../generated/prisma/client.js';
import { loadEnv } from '../config/env.js';
import { snapToGrid } from '../common/geo.js';
import { StorageService } from '../uploads/storage.service.js';

export const INTERESTS: [slug: string, label: string, emoji: string][] = [
  ['coffee', 'Coffee', '☕'],
  ['hiking', 'Hiking', '🥾'],
  ['music', 'Live music', '🎶'],
  ['travel', 'Travel', '✈️'],
  ['fitness', 'Fitness', '🏋️'],
  ['running', 'Running', '🏃'],
  ['cooking', 'Cooking', '🍳'],
  ['foodie', 'Foodie', '🍜'],
  ['photography', 'Photography', '📷'],
  ['art', 'Art', '🎨'],
  ['books', 'Books', '📚'],
  ['film', 'Film', '🎬'],
  ['gaming', 'Gaming', '🎮'],
  ['tech', 'Tech', '💻'],
  ['design', 'Design', '✏️'],
  ['yoga', 'Yoga', '🧘'],
  ['dancing', 'Dancing', '💃'],
  ['cycling', 'Cycling', '🚴'],
  ['football', 'Football', '⚽'],
  ['cricket', 'Cricket', '🏏'],
  ['nightlife', 'Nightlife', '🌙'],
  ['pets', 'Pets', '🐾'],
  ['fashion', 'Fashion', '🧥'],
  ['nature', 'Nature', '🌿'],
  ['languages', 'Languages', '🗣️'],
  ['volunteering', 'Volunteering', '🤝'],
  ['startups', 'Startups', '🚀'],
  ['wine', 'Wine', '🍷'],
  ['board-games', 'Board games', '🎲'],
  ['beach', 'Beach', '🏖️'],
  ['pride', 'Pride', '🏳️‍🌈'],
  ['drag', 'Drag shows', '💄'],
  ['karaoke', 'Karaoke', '🎤'],
  ['brunch', 'Brunch', '🥂'],
  ['theatre', 'Theatre', '🎭'],
  ['activism', 'Activism', '✊'],
];

const DEMO_NAMES = [
  'Aria', 'Noah', 'Maya', 'Leo', 'Zara', 'Kai', 'Ivy', 'Ethan', 'Nora', 'Rafi', 'Lena', 'Omar',
  'Sofia', 'Arman', 'Mila', 'Theo', 'Ayaan', 'Elena', 'Jonah', 'Tara', 'Nadia', 'Ruben', 'Isla', 'Samir',
];
const DEMO_BIOS = [
  'Coffee first, adventures second. New in the neighbourhood.',
  'Weekend hiker, weekday designer. Ask me about the best street food around.',
  'Always looking for the next live gig. Vinyl collector. Drag brunch regular.',
  'Runner, reader, terrible cook (working on it).',
  'Photographer chasing golden hour. Let’s explore the city.',
  'Board game nights and long walks. Say hi!',
  'Pride volunteer every year. Building a startup, learning guitar, drinking too much tea.',
  'Here to meet people in the community who love good food and better conversation.',
];

/** Profile details for demo member i: a varied, believable mix (each field cycles at its own pace). */
function demoDetails(i: number) {
  // One per DEMO_NAMES entry, in the same order.
  const identities: GenderIdentity[] = [
    'WOMAN', 'MAN', 'WOMAN', 'MAN', 'TRANS_WOMAN', 'NON_BINARY', 'WOMAN', 'MAN', 'WOMAN', 'MAN', 'TRANS_WOMAN', 'MAN',
    'WOMAN', 'MAN', 'GENDERQUEER', 'TRANS_MAN', 'MAN', 'WOMAN', 'MAN', 'NON_BINARY', 'WOMAN', 'MAN', 'WOMAN', 'MAN',
  ];
  const genderIdentity = identities[i % identities.length]!;
  const pronouns =
    genderIdentity === 'MAN' || genderIdentity === 'TRANS_MAN' ? 'he/him' : genderIdentity === 'WOMAN' || genderIdentity === 'TRANS_WOMAN' ? 'she/her' : 'they/them';
  const orientation: Orientation =
    genderIdentity === 'MAN' || genderIdentity === 'TRANS_MAN'
      ? (['GAY', 'GAY', 'BISEXUAL'] as const)[i % 3]!
      : genderIdentity === 'WOMAN' || genderIdentity === 'TRANS_WOMAN'
        ? (['LESBIAN', 'BISEXUAL', 'PANSEXUAL'] as const)[i % 3]!
        : (['QUEER', 'PANSEXUAL'] as const)[i % 2]!;
  const positions: Position[] = ['TOP', 'VERS_TOP', 'VERSATILE', 'VERS_BOTTOM', 'BOTTOM', 'SIDE'];
  const bodyTypes: BodyType[] = ['SLIM', 'AVERAGE', 'ATHLETIC', 'MUSCULAR', 'STOCKY', 'AVERAGE', 'LARGE'];
  const statuses: RelationshipStatus[] = ['SINGLE', 'SINGLE', 'SINGLE', 'DATING', 'OPEN', 'PARTNERED'];
  const wants: LookingFor[][] = [['CHAT', 'FRIENDS'], ['DATES', 'RELATIONSHIP'], ['FRIENDS', 'NETWORKING'], ['MEET_NOW', 'CHAT'], ['DATES'], ['FRIENDS', 'DATES', 'CHAT']];
  return {
    pronouns,
    genderIdentity,
    orientation,
    // Members choose which details to share: leave some empty, like real profiles.
    position: genderIdentity === 'MAN' && i % 3 !== 2 ? positions[i % positions.length]! : null,
    bodyType: i % 5 === 4 ? null : bodyTypes[i % bodyTypes.length]!,
    relationshipStatus: statuses[i % statuses.length]!,
    lookingFor: wants[i % wants.length]!,
    heightCm: i % 4 === 3 ? null : 160 + ((i * 7) % 30),
    weightKg: i % 3 === 1 ? null : 55 + ((i * 11) % 40),
  };
}

const DEMO_MOMENTS: [author: number, hoursAgo: number, body: string, photo: boolean][] = [
  [3, 70, 'Sunday hike, who’s in next week? Easy trail, great views 🌿', true],
  [7, 62, 'New book club starting next week, queer authors only 📚 Message me if you want in', false],
  [1, 55, 'Found the best chai spot in the old town. Ask me where ☕', true],
  [10, 49, 'Board games at mine on Friday. Bring your competitive spirit 🎲', false],
  [5, 40, 'Trying film photography. First roll came back today and I’m obsessed 📷', true],
  [0, 33, 'Who’s going to the Pride picnic on Saturday? Bringing snacks 🏳️‍🌈', true],
  [12, 26, 'Volunteering at the community centre this weekend. We always need more hands 🤝', false],
  [2, 20, 'Drag brunch was iconic. My face still hurts from laughing 💄', true],
  [8, 14, 'Morning run done: 8 km and one very judgmental cat on the way 🏃', false],
  [4, 9, 'Karaoke night: I will be singing ABBA whether you like it or not 🎤', false],
  [6, 5, 'Golden hour from the rooftop tonight 🌇', true],
  [9, 2, 'Rainy day, warm soup, good playlist. Recommendations welcome 🎧', false],
];
const DEMO_COMMENTS = ['Count me in 🙌', 'Love this!', 'Where is this?', 'Save me a seat!', 'So good 😍', 'Next time invite me!'];

async function main() {
  const env = loadEnv();
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  try {
    for (const [slug, label, emoji] of INTERESTS) {
      await prisma.interest.upsert({ where: { slug }, create: { slug, label, emoji }, update: { label, emoji } });
    }
    console.log(`Seeded ${INTERESTS.length} interests`);

    const demoIndex = process.argv.indexOf('--demo');
    if (demoIndex === -1) return;
    if (env.NODE_ENV === 'production') throw new Error('Refusing to create demo users in production');
    const lat = Number(process.argv[demoIndex + 1]);
    const lng = Number(process.argv[demoIndex + 2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Usage: --demo <latitude> <longitude>');
    await seedDemo(prisma, env, lat, lng);
  } finally {
    await prisma.$disconnect();
  }
}

async function seedDemo(prisma: PrismaClient, env: ReturnType<typeof loadEnv>, lat: number, lng: number) {
  const storage = new StorageService(env);
  const hasher = new PasswordHasher();
  const passwordHash = await hasher.hash('NearwaveDemo1');
  const interests = await prisma.interest.findMany({ select: { id: true } });
  const userIds: string[] = [];

  for (let i = 0; i < DEMO_NAMES.length; i++) {
    const email = `demo${String(i + 1).padStart(2, '0')}@nearwave.dev`;
    // Spread people from ~300 m to ~30 km away, in every direction.
    const distanceKm = 0.3 + Math.pow(i / DEMO_NAMES.length, 2) * 30;
    const bearing = (i * 137.5 * Math.PI) / 180;
    const dLat = (distanceKm / 111.32) * Math.cos(bearing);
    const dLng = (distanceKm / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(bearing);
    const point = snapToGrid(lat + dLat, lng + dLng);
    const age = 21 + ((i * 7) % 20);
    const dob = new Date(Date.UTC(new Date().getUTCFullYear() - age, (i * 5) % 12, 1 + ((i * 3) % 27)));
    const lastActive = new Date(Date.now() - (i % 3 === 0 ? 0 : i * 37 * 60 * 1000));

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, moments: { select: { photos: { select: { storageKey: true } } } } },
    });
    if (existing) {
      await prisma.user.delete({ where: { id: existing.id } });
      await storage.deletePrefix('avatars', existing.id);
      await Promise.all(existing.moments.flatMap((m) => m.photos.map((p) => storage.delete(p.storageKey))));
    }

    const userId = randomUUID();
    userIds.push(userId);
    const photoKey = `avatars/${userId}/${randomUUID()}.webp`;
    const { data, tint } = await demoPortrait(i);
    await storage.put(photoKey, data, 'image/webp');
    // Some members show a few more photos on their profile.
    const extras = await Promise.all(
      Array.from({ length: i % 3 }, async (_, k) => {
        const key = `avatars/${userId}/${randomUUID()}.webp`;
        const extra = await demoPortrait(i + k + 3);
        await storage.put(key, extra.data, 'image/webp');
        return { storageKey: key, tint: extra.tint, width: 1080, height: 1350, position: k + 1 };
      }),
    );
    const { pronouns, ...details } = demoDetails(i);

    await prisma.user.create({
      data: {
        id: userId,
        email,
        passwordHash,
        emailVerifiedAt: new Date(),
        dateOfBirth: dob,
        ageVerification: 'SELF_DECLARED',
        verifiedAt: i % 4 === 0 ? new Date() : null,
        termsAcceptedAt: new Date(),
        termsVersion: env.TERMS_VERSION,
        onboardedAt: new Date(),
        lastActiveAt: lastActive,
        profile: { create: { displayName: DEMO_NAMES[i]!, bio: DEMO_BIOS[i % DEMO_BIOS.length]!, photoKey, photoTint: tint, pronouns, ...details } },
        photos: { create: extras },
        privacy: { create: { locationSharing: true } },
        location: { create: { latitude: point.latitude, longitude: point.longitude, accuracyM: 25 } },
        interests: {
          create: [0, 1, 2, 3].map((k) => ({ interestId: interests[(i * 3 + k * 5) % interests.length]!.id })),
        },
      },
    });
  }
  console.log(`Seeded ${DEMO_NAMES.length} demo users around ${lat}, ${lng} (password: NearwaveDemo1)`);

  // Everyone follows a few neighbours, so Following and follower counts have something in them.
  await prisma.follow.createMany({
    data: userIds.flatMap((followerId, i) =>
      [1, 4, 9].map((step) => ({ followerId, followeeId: userIds[(i + step) % userIds.length]! })),
    ),
    skipDuplicates: true,
  });

  // Oldest first: moment ids are time-ordered, so insertion order is feed order.
  const moments = [...DEMO_MOMENTS].sort((a, b) => b[1] - a[1]);
  for (const [n, [author, hoursAgo, body, withPhoto]] of moments.entries()) {
    const authorId = userIds[author % userIds.length]!;
    const moment = await prisma.moment.create({
      data: { authorId, body, createdAt: new Date(Date.now() - hoursAgo * 3600 * 1000) },
      select: { id: true },
    });
    if (withPhoto) {
      const key = `moments/${moment.id}/${randomUUID()}.webp`;
      const scene = await demoScene(n);
      await storage.put(key, scene.data, 'image/webp');
      await prisma.momentPhoto.create({ data: { momentId: moment.id, storageKey: key, tint: scene.tint, width: 1080, height: 810, position: 0 } });
    }
    const fans = userIds.filter((id, k) => id !== authorId && (k * 7 + n) % 5 < 2);
    await prisma.momentLike.createMany({ data: fans.map((userId) => ({ momentId: moment.id, userId })), skipDuplicates: true });
    for (const [c, commenter] of fans.slice(0, n % 3).entries()) {
      await prisma.momentComment.create({ data: { momentId: moment.id, authorId: commenter, body: DEMO_COMMENTS[(n + c) % DEMO_COMMENTS.length]! } });
    }
  }
  console.log(`Seeded follows and ${moments.length} moments`);
}

/** A simple landscape placeholder for moment photos: sky, sun and hills in the brand's warm palette. */
async function demoScene(i: number) {
  const skies = [
    ['#FF7A45', '#8B5CFF'], ['#FFB347', '#FF3D7F'], ['#5B8CFF', '#3DF5A8'], ['#FF9A8B', '#6A82FB'], ['#F7797D', '#C471F5'],
  ];
  const [a, b] = skies[i % skies.length]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="810">
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
    <rect width="1080" height="810" fill="url(#s)"/>
    <circle cx="${300 + (i * 97) % 480}" cy="330" r="110" fill="#fff" fill-opacity="0.55"/>
    <path d="M0 620 C 220 480, 420 700, 640 560 S 980 520, 1080 600 L1080 810 L0 810 Z" fill="#000" fill-opacity="0.28"/>
    <path d="M0 700 C 260 620, 520 780, 760 680 S 1000 660, 1080 700 L1080 810 L0 810 Z" fill="#000" fill-opacity="0.38"/>
  </svg>`;
  const data = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  return { data, tint: a };
}

/** A soft abstract gradient portrait placeholder (no external images needed). */
async function demoPortrait(i: number) {
  const palettes = [
    ['#FF6B4A', '#7B2FF7'], ['#00C2A8', '#1B3B6F'], ['#FFB347', '#E94057'], ['#5B8CFF', '#A05CFF'],
    ['#F7797D', '#FBD786'], ['#43C6AC', '#191654'], ['#FF9A8B', '#6A82FB'], ['#C471F5', '#FA71CD'],
  ];
  const [a, b] = palettes[i % palettes.length]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <radialGradient id="h" cx="0.3" cy="0.25" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1080" height="1350" fill="url(#g)"/>
    <rect width="1080" height="1350" fill="url(#h)"/>
    <circle cx="540" cy="560" r="190" fill="#fff" fill-opacity="0.22"/>
    <path d="M200 1350 C 220 1000, 860 1000, 880 1350 Z" fill="#fff" fill-opacity="0.22"/>
  </svg>`;
  const data = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  return { data, tint: a };
}

await main();
