import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import type { AuthenticationStorage, RefreshTokenRecord, RefreshTokenStore } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaRefreshTokenStore } from '../src/auth/prisma-refresh-token.store.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

/**
 * Runs @nestjs/authentication's official storage contract against the PostgreSQL store.
 * The contract invents user ids ("user-1"); this wrapper maps each onto a real user row so the
 * foreign key and uuid column are satisfied.
 */
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const noStorage = { registerSource: () => undefined } as unknown as AuthenticationStorage;

function mapped(store: RefreshTokenStore): RefreshTokenStore {
  const toReal = new Map<string, string>();
  const toFake = new Map<string, string>();
  const real = async (fake: string) => {
    let id = toReal.get(fake);
    if (!id) {
      id = randomUUID();
      await prisma.user.create({ data: { id, email: `${id}@contract.test`, passwordHash: 'x' } });
      toReal.set(fake, id);
      toFake.set(id, fake);
    }
    return id;
  };
  return {
    async getRefreshToken(id) {
      const record = await store.getRefreshToken(id);
      return record ? { ...record, userId: toFake.get(record.userId) ?? record.userId } : undefined;
    },
    async saveRefreshToken(record: RefreshTokenRecord) {
      await store.saveRefreshToken({ ...record, userId: await real(record.userId) });
    },
    markRefreshTokenUsed: (id, at) => store.markRefreshTokenUsed(id, at),
    revokeRefreshTokenFamily: (familyId) => store.revokeRefreshTokenFamily(familyId),
    isRefreshTokenFamilyRevoked: (familyId) => store.isRefreshTokenFamilyRevoked(familyId),
    async revokeUserRefreshTokens(userId) {
      await store.revokeUserRefreshTokens(await real(userId));
    },
  };
}

describe('PrismaRefreshTokenStore satisfies the @nestjs/authentication contract', () => {
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { endsWith: '@contract.test' } } });
    await prisma.$disconnect();
  });

  const cases = authenticationStoreContract(
    async () => ({ refreshTokens: mapped(new PrismaRefreshTokenStore(prisma as unknown as PrismaService, noStorage)) }),
    { contracts: ['refreshTokens'] },
  );
  for (const testCase of cases) {
    it(testCase.name, () => testCase.run());
  }
});
