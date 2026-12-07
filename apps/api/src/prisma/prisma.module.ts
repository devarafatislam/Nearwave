import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}

/** PostgreSQL unique-violation detection for Prisma errors (P2002) and raw driver errors (23505). */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { code?: string; cause?: unknown };
  if (e.code === 'P2002' || e.code === '23505') return true;
  return e.cause ? isUniqueViolation(e.cause) : false;
}
