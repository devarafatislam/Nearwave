import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AdminOnly } from '../auth/access.decorators.js';
import { ApiError } from '../common/errors.js';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminService } from './admin.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AccountActionsService } from './account-actions.service.js';

const id = z.uuid();
const reason = z.string().trim().min(3, 'Write a short reason').max(500);
const usersQuery = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']).optional(),
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
const pageQuery = z.object({ before: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
const auditQuery = z.object({ userId: z.uuid().optional(), before: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });
const suspendSchema = z.strictObject({ days: z.number().int().min(1).max(365).optional(), reason });
const reasonSchema = z.strictObject({ reason });
const mediaKind = z.enum(['profile-photo', 'photo', 'private-photo', 'moment']);

/**
 * The admin panel's API. Administrators only (role ADMIN, set in the database). Reads of a
 * member's private data and every action are written to the audit trail.
 */
@ApiTags('admin')
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly audit: AdminAuditService,
    private readonly actions: AccountActionsService,
  ) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('audit')
  auditLog(@Query({ schema: auditQuery }) query: z.infer<typeof auditQuery>) {
    return this.audit.list({ targetUserId: query.userId, before: query.before, limit: query.limit });
  }

  @Get('users')
  users(@Query({ schema: usersQuery }) query: z.infer<typeof usersQuery>) {
    return this.admin.searchUsers(query);
  }

  @Get('users/:id')
  user(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) userId: string) {
    return this.admin.user(me.id, userId);
  }

  @Get('users/:id/conversations')
  conversations(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) userId: string) {
    return this.admin.conversations(me.id, userId);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) conversationId: string, @Query({ schema: pageQuery }) query: z.infer<typeof pageQuery>) {
    return this.admin.messages(me.id, conversationId, query.before, query.limit);
  }

  /** With `days`: a temporary suspension that ends by itself. Without: until reinstated. */
  @Post('users/:id/suspend')
  @HttpCode(200)
  suspend(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) userId: string, @Body({ schema: suspendSchema }) body: z.infer<typeof suspendSchema>) {
    return this.actions.suspend(me.id, userId, body);
  }

  /** Permanent: the account can no longer sign in. */
  @Post('users/:id/ban')
  @HttpCode(200)
  ban(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) userId: string, @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>) {
    return this.actions.ban(me.id, userId, body.reason);
  }

  @Post('users/:id/reinstate')
  @HttpCode(200)
  reinstate(@CurrentUser() me: AuthUser, @Param('id', { schema: id }) userId: string, @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>) {
    return this.actions.reinstate(me.id, userId, body.reason);
  }

  /** `mediaId` is the photo or moment id (any value for `profile-photo`). */
  @Delete('users/:id/media/:kind/:mediaId')
  @HttpCode(204)
  async removeMedia(
    @CurrentUser() me: AuthUser,
    @Param('id', { schema: id }) userId: string,
    @Param('kind', { schema: mediaKind }) kind: z.infer<typeof mediaKind>,
    @Param('mediaId', { schema: z.string().max(64) }) mediaId: string,
    @Body({ schema: reasonSchema }) body: z.infer<typeof reasonSchema>,
  ) {
    if (kind !== 'profile-photo' && !id.safeParse(mediaId).success) throw ApiError.badRequest('validation_failed', 'Invalid media id');
    await this.admin.removeMedia(me.id, userId, kind, mediaId, body.reason);
  }
}
