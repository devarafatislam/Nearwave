import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { NotificationsService } from './notifications.service.js';
import { AllowIncomplete } from '../auth/access.decorators.js';
import type { AuthUser } from '../auth/auth-user.js';

const listSchema = z.object({ before: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(50).default(30) });
const readSchema = z.strictObject({ ids: z.array(z.uuid()).max(100).optional() });
const deviceSchema = z.strictObject({ token: z.string().min(10).max(4096), platform: z.enum(['IOS', 'ANDROID']) });

@ApiTags('notifications')
@Controller('me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  list(@CurrentUser() user: AuthUser, @Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.notifications.list(user.id, query.before, query.limit);
  }

  /** Marks the given notifications read, or all of them when `ids` is omitted. */
  @Post('notifications/read')
  @HttpCode(204)
  async markRead(@CurrentUser() user: AuthUser, @Body({ schema: readSchema }) body: z.infer<typeof readSchema>) {
    await this.notifications.markRead(user.id, body.ids);
  }

  @Get('badges')
  badges(@CurrentUser() user: AuthUser) {
    return this.notifications.badges(user.id);
  }

  @AllowIncomplete()
  @Put('devices')
  @HttpCode(204)
  async registerDevice(@CurrentUser() user: AuthUser, @Body({ schema: deviceSchema }) body: z.infer<typeof deviceSchema>) {
    await this.notifications.registerDevice(user.id, body.token, body.platform);
  }

  @AllowIncomplete()
  @Delete('devices/:token')
  @HttpCode(204)
  async unregisterDevice(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    await this.notifications.unregisterDevice(user.id, token);
  }
}
