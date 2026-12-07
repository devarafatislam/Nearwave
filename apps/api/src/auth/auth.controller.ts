import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { AllowIncomplete, AllowRestricted } from './access.decorators.js';
import type { AuthUser } from './auth-user.js';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
  type ResetPasswordInput,
  type VerifyEmailInput,
} from './auth.schemas.js';

/** Credential routes are throttled hard per IP: 10 attempts a minute. */
const STRICT = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post('register')
  register(@Body({ schema: registerSchema }) body: RegisterInput) {
    return this.auth.register(body);
  }

  @Public()
  @Throttle(STRICT)
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) body: LoginInput) {
    return this.auth.login(body);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshSchema }) body: RefreshInput) {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Body({ schema: refreshSchema }) body: RefreshInput) {
    await this.auth.logout(body.refreshToken);
  }

  @AllowIncomplete()
  @Throttle(STRICT)
  @Post('email/verify')
  @HttpCode(204)
  async verifyEmail(@CurrentUser() user: AuthUser, @Body({ schema: verifyEmailSchema }) body: VerifyEmailInput) {
    await this.auth.verifyEmail(user, body.code);
  }

  @AllowIncomplete()
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post('email/resend')
  @HttpCode(204)
  async resendVerification(@CurrentUser() user: AuthUser) {
    await this.auth.resendVerification(user);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post('password/forgot')
  @HttpCode(202)
  forgotPassword(@Body({ schema: forgotPasswordSchema }) body: ForgotPasswordInput) {
    this.auth.requestPasswordReset(body.email);
    return { message: 'If an account exists for that email, a reset code is on its way.' };
  }

  @Public()
  @Throttle(STRICT)
  @Post('password/reset')
  @HttpCode(204)
  async resetPassword(@Body({ schema: resetPasswordSchema }) body: ResetPasswordInput) {
    await this.auth.resetPassword(body);
  }

  /** Signs out every device (revokes every refresh token of the account). */
  @AllowRestricted()
  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@CurrentUser() user: AuthUser) {
    await this.auth.revokeAll(user.id);
  }
}
