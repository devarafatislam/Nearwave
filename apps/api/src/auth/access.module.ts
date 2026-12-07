import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccountStateGuard } from './account-state.guard.js';

/**
 * Global guards run in the order their modules are imported. Importing this module right after
 * AuthModule makes the account-state guard run after authentication has set the user.
 */
@Module({
  providers: [{ provide: APP_GUARD, useClass: AccountStateGuard }],
})
export class AccessModule {}
