import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ConversationsService } from './conversations.service.js';
import { uploadInterceptor } from '../profiles/profiles.controller.js';
import type { AuthUser } from '../auth/auth-user.js';

const id = z.uuid();
const clientId = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid client id');
const textSchema = z.strictObject({ body: z.string().trim().min(1).max(2000), clientId });
// Multipart fields arrive as strings: viewOnce is "true" or "false".
const imageFieldsSchema = z.object({ clientId, viewOnce: z.stringbool().default(false) });
const pageSchema = z.object({ before: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(40) });
const listSchema = z.object({ before: z.iso.datetime().optional(), limit: z.coerce.number().int().min(1).max(100).default(50) });

@ApiTags('messaging')
@Controller()
export class MessagingController {
  constructor(
    private readonly conversations: ConversationsService,
  ) {}

  // ─── Conversations ───────────────────────────────────────────────────────

  /** Opens (or creates) the conversation with a member. Messages then go straight to them. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('users/:id/conversation')
  @HttpCode(200)
  open(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) targetId: string) {
    return this.conversations.open(user.id, targetId);
  }

  @Get('conversations')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.conversations.list(user.id, query.limit, query.before ? new Date(query.before) : undefined);
  }

  @Get('conversations/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) conversationId: string) {
    return this.conversations.get(user.id, conversationId);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) conversationId: string, @Query({ schema: pageSchema }) query: z.infer<typeof pageSchema>) {
    return this.conversations.messages(user.id, conversationId, query.before, query.limit);
  }

  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post('conversations/:id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) conversationId: string, @Body({ schema: textSchema }) body: z.infer<typeof textSchema>) {
    return this.conversations.sendText(user.id, conversationId, body.body, body.clientId);
  }

  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Post('conversations/:id/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  sendImage(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: id }) conversationId: string,
    @Body({ schema: imageFieldsSchema }) body: z.infer<typeof imageFieldsSchema>,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.conversations.sendImage(user.id, conversationId, file?.buffer, body.clientId, body.viewOnce);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('conversations/:id/messages/:messageId/open')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  openFlash(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) conversationId: string, @Param('messageId', { schema: id }) messageId: string) {
    return this.conversations.openFlash(user.id, conversationId, messageId);
  }

  @Post('conversations/:id/read')
  @HttpCode(200)
  markRead(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) conversationId: string) {
    return this.conversations.markRead(user.id, conversationId);
  }
}
