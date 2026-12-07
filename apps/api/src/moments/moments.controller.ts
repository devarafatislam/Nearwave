import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import { MAX_MOMENT_PHOTOS, MomentsService } from './moments.service.js';
import { AdminOnly } from '../auth/access.decorators.js';
import { MAX_UPLOAD_BYTES } from '../uploads/image-processor.service.js';
import type { AuthUser } from '../auth/auth-user.js';

const id = z.uuid();
const feedSchema = z.object({
  scope: z.enum(['nearby', 'following']).default('nearby'),
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(30).default(15),
});
const pageSchema = z.object({ before: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });
const createSchema = z.object({ body: z.string().max(1000, 'Keep it under 1000 characters').default('') });
const commentSchema = z.strictObject({ body: z.string().trim().min(1, 'Write a comment').max(500) });

const photosInterceptor = FilesInterceptor('photos', MAX_MOMENT_PHOTOS, {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_MOMENT_PHOTOS, fields: 5 },
});

@ApiTags('moments')
@Controller()
export class MomentsController {
  constructor(private readonly moments: MomentsService) {}

  @Get('moments')
  feed(@CurrentUser() user: AuthUser, @Query({ schema: feedSchema }) query: z.infer<typeof feedSchema>) {
    return this.moments.feed(user.id, query.scope, query.before, query.limit);
  }

  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @Post('moments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photosInterceptor)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.moments.create(user.id, body.body, (files ?? []).map((file) => file.buffer));
  }

  @Get('moments/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string) {
    return this.moments.get(user.id, momentId);
  }

  @Delete('moments/:id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string) {
    await this.moments.remove(user.id, momentId);
  }

  @Get('users/:id/moments')
  byUser(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) authorId: string, @Query({ schema: pageSchema }) query: z.infer<typeof pageSchema>) {
    return this.moments.byUser(user.id, authorId, query.before, query.limit);
  }

  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Put('moments/:id/like')
  like(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string) {
    return this.moments.like(user.id, momentId);
  }

  @Delete('moments/:id/like')
  unlike(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string) {
    return this.moments.unlike(user.id, momentId);
  }

  @Get('moments/:id/comments')
  comments(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string, @Query({ schema: pageSchema }) query: z.infer<typeof pageSchema>) {
    return this.moments.comments(user.id, momentId, query.before, query.limit);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('moments/:id/comments')
  comment(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string, @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>) {
    return this.moments.addComment(user.id, momentId, body.body);
  }

  @Delete('moments/:id/comments/:commentId')
  @HttpCode(204)
  async deleteComment(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string, @Param('commentId', { schema: id }) commentId: string) {
    await this.moments.deleteComment(user.id, momentId, commentId);
  }

  // ─── Moderation ───────────────────────────────────────────────────────────

  @AdminOnly()
  @Get('admin/moments/:id')
  adminGet(@Param('id', { schema: id }) momentId: string) {
    return this.moments.adminGet(momentId);
  }

  @AdminOnly()
  @Delete('admin/moments/:id')
  @HttpCode(204)
  async adminRemove(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) momentId: string) {
    await this.moments.remove(user.id, momentId, true);
  }
}
