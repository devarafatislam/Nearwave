import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AccountService } from './account.service.js';
import { AllowIncomplete, AllowRestricted } from '../auth/access.decorators.js';
import { newPasswordSchema } from '../auth/auth.schemas.js';
import type { AuthUser } from '../auth/auth-user.js';

const dateOfBirthSchema = z.strictObject({ dateOfBirth: z.string().max(10) });
const changePasswordSchema = z.strictObject({ currentPassword: z.string().min(1).max(4096), newPassword: newPasswordSchema });
const deleteAccountSchema = z.strictObject({ password: z.string().min(1).max(4096) });

@ApiTags('account')
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @AllowRestricted()
  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.account.me(user.id);
  }

  @AllowIncomplete()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('date-of-birth')
  @HttpCode(200)
  setDateOfBirth(@CurrentUser() user: AuthUser, @Body({ schema: dateOfBirthSchema }) body: z.infer<typeof dateOfBirthSchema>) {
    return this.account.setDateOfBirth(user.id, body.dateOfBirth);
  }

  @AllowIncomplete()
  @Post('onboarding/complete')
  @HttpCode(200)
  completeOnboarding(@CurrentUser() user: AuthUser) {
    return this.account.completeOnboarding(user.id);
  }

  @AllowIncomplete()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Patch('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() user: AuthUser, @Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>) {
    await this.account.changePassword(user.id, body.currentPassword, body.newPassword);
  }

  /** Suspended users may still delete their account. */
  @AllowRestricted()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Delete()
  @HttpCode(204)
  async deleteAccount(@CurrentUser() user: AuthUser, @Body({ schema: deleteAccountSchema }) body: z.infer<typeof deleteAccountSchema>) {
    await this.account.deleteAccount(user.id, body.password);
  }
}
