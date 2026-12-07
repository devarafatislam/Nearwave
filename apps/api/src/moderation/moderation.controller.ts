import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ModerationService } from './moderation.service.js';
import { AdminOnly } from '../auth/access.decorators.js';
import type { AuthUser } from '../auth/auth-user.js';

const reportSchema = z.strictObject({
  reason: z.enum(['SPAM', 'HARASSMENT', 'INAPPROPRIATE_CONTENT', 'FAKE_PROFILE', 'UNDERAGE', 'SCAM', 'OTHER']),
  details: z.string().trim().max(1000).default(''),
  messageId: z.uuid().optional(),
  momentId: z.uuid().optional(),
  alsoBlock: z.boolean().default(true),
});

const resolveSchema = z.strictObject({
  action: z.enum(['DISMISS', 'WARN', 'SUSPEND', 'BAN', 'REINSTATE']),
  note: z.string().trim().min(1).max(900),
  /** SUSPEND only: a temporary suspension of this many days. Omitted: until reinstated. */
  days: z.number().int().min(1).max(365).optional(),
});

const listSchema = z.object({
  status: z.enum(['OPEN', 'ACTIONED', 'DISMISSED']).default('OPEN'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

@ApiTags('moderation')
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @Post('users/:id/report')
  @HttpCode(201)
  report(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string, @Body({ schema: reportSchema }) body: z.infer<typeof reportSchema>) {
    return this.moderation.report(user.id, id, body);
  }

  @AdminOnly()
  @Get('admin/reports')
  listReports(@Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.moderation.listReports(query.status, query.limit);
  }

  @AdminOnly()
  @Post('admin/reports/:id/resolve')
  @HttpCode(204)
  async resolve(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string, @Body({ schema: resolveSchema }) body: z.infer<typeof resolveSchema>) {
    await this.moderation.resolve(user.id, id, body.action, body.note, body.action === 'SUSPEND' ? body.days : undefined);
  }
}
