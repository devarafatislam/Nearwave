import { Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { SocialService } from './social.service.js';
import type { AuthUser } from '../auth/auth-user.js';

@ApiTags('social')
@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Throttle({ default: { limit: 30, ttl: 60 * 60_000 } })
  @Post('users/:id/wave')
  @HttpCode(200)
  wave(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string) {
    return this.social.wave(user.id, id);
  }

  @Get('me/waves')
  waves(@CurrentUser() user: AuthUser) {
    return this.social.receivedWaves(user.id);
  }

  @Get('me/visitors')
  visitors(@CurrentUser() user: AuthUser) {
    return this.social.visitors(user.id);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Put('users/:id/follow')
  follow(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string) {
    return this.social.follow(user.id, id);
  }

  @Delete('users/:id/follow')
  unfollow(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string) {
    return this.social.unfollow(user.id, id);
  }

  @Get('me/following')
  following(@CurrentUser() user: AuthUser) {
    return this.social.following(user.id);
  }

  @Get('me/followers')
  followers(@CurrentUser() user: AuthUser) {
    return this.social.followers(user.id);
  }
}
