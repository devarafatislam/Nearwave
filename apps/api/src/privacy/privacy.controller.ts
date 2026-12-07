import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrivacyService } from './privacy.service.js';
import { updatePrivacySchema, type UpdatePrivacyInput } from './privacy.schemas.js';
import { AllowIncomplete } from '../auth/access.decorators.js';
import type { AuthUser } from '../auth/auth-user.js';

const userId = z.uuid();

@ApiTags('privacy')
@Controller()
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @AllowIncomplete()
  @Get('me/privacy')
  get(@CurrentUser() user: AuthUser) {
    return this.privacy.get(user.id);
  }

  @AllowIncomplete()
  @Patch('me/privacy')
  update(@CurrentUser() user: AuthUser, @Body({ schema: updatePrivacySchema }) body: UpdatePrivacyInput) {
    return this.privacy.update(user.id, body);
  }

  @Get('me/blocks')
  listBlocked(@CurrentUser() user: AuthUser) {
    return this.privacy.listBlocked(user.id);
  }

  @Put('users/:id/block')
  @HttpCode(204)
  async block(@CurrentUser() user: AuthUser, @Param('id', { schema: userId }) id: string) {
    await this.privacy.block(user.id, id);
  }

  @Delete('users/:id/block')
  @HttpCode(204)
  async unblock(@CurrentUser() user: AuthUser, @Param('id', { schema: userId }) id: string) {
    await this.privacy.unblock(user.id, id);
  }
}
