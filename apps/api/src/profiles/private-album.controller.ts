import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrivateAlbumService, MAX_PRIVATE_PHOTOS } from './private-album.service.js';
import { uploadInterceptor } from './profiles.controller.js';
import type { AuthUser } from '../auth/auth-user.js';

const id = z.uuid();
const orderSchema = z.strictObject({ ids: z.array(z.uuid()).min(1).max(MAX_PRIVATE_PHOTOS) });

/** Responses that carry signed photo links are never cached by intermediaries. */
@ApiTags('private album')
@Controller()
export class PrivateAlbumController {
  constructor(private readonly album: PrivateAlbumService) {}

  @Get('me/private-photos')
  @Header('Cache-Control', 'no-store')
  mine(@CurrentUser() user: AuthUser) {
    return this.album.mine(user.id);
  }

  @Throttle({ default: { limit: 30, ttl: 60 * 60_000 } })
  @Post('me/private-photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  @Header('Cache-Control', 'no-store')
  add(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.album.add(user.id, file?.buffer);
  }

  @Delete('me/private-photos/:photoId')
  @Header('Cache-Control', 'no-store')
  remove(@CurrentUser() user: AuthUser, @Param('photoId', { schema: id }) photoId: string) {
    return this.album.remove(user.id, photoId);
  }

  @Put('me/private-photos/order')
  @Header('Cache-Control', 'no-store')
  reorder(@CurrentUser() user: AuthUser, @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>) {
    return this.album.reorder(user.id, body.ids);
  }

  @Get('me/private-album/viewers')
  viewers(@CurrentUser() user: AuthUser) {
    return this.album.viewers(user.id);
  }

  /** Approves someone's request, or shares the album with them unasked. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('me/private-album/viewers/:userId')
  @HttpCode(200)
  grant(@CurrentUser() user: AuthUser, @Param('userId', { schema: id }) viewerId: string) {
    return this.album.grant(user.id, viewerId);
  }

  /** Declines a request or takes access back. */
  @Delete('me/private-album/viewers/:userId')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthUser, @Param('userId', { schema: id }) viewerId: string) {
    await this.album.revoke(user.id, viewerId);
  }

  @Get('users/:id/private-album')
  @Header('Cache-Control', 'no-store')
  view(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) ownerId: string) {
    return this.album.view(user.id, ownerId);
  }

  @Throttle({ default: { limit: 30, ttl: 60 * 60_000 } })
  @Post('users/:id/private-album/request')
  @HttpCode(200)
  request(@CurrentUser() user: AuthUser, @Param('id', { schema: id }) ownerId: string) {
    return this.album.request(user.id, ownerId);
  }
}
