import { Inject, Injectable, Logger } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { UsersRepository } from '../users/users.repository.js';
import { VerificationCodesService } from './verification-codes.service.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { ApiError } from '../common/errors.js';
import { isUniqueViolation } from '../prisma/prisma.module.js';
import type { AuthUser } from './auth-user.js';
import type { LoginInput, RegisterInput, ResetPasswordInput } from './auth.schemas.js';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly codes: VerificationCodesService,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async register(input: RegisterInput): Promise<AuthTokens> {
    let user: AuthUser;
    try {
      user = await this.users.create(input.email, await this.hasher.hash(input.password), this.env.TERMS_VERSION);
    } catch (error) {
      if (isUniqueViolation(error)) throw ApiError.conflict('email_taken', 'An account with this email already exists');
      throw error;
    }
    await this.sendVerificationCode(user.id, user.email);
    return this.issue(user.id);
  }

  async login(input: LoginInput): Promise<AuthTokens> {
    const found = await this.users.findCredentials(input.email);
    // Verify against a dummy hash when there is no account: identical timing for unknown emails.
    const valid = await this.hasher.verify(input.password, found?.passwordHash);
    if (!valid || !found) throw ApiError.unauthorized('invalid_credentials', 'Incorrect email or password');
    if (found.user.status === 'BANNED') throw ApiError.forbidden('account_banned', 'This account has been banned');
    if (this.hasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, await this.hasher.hash(input.password));
    }
    return this.issue(found.user.id);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const pair = await this.tokens.refresh(refreshToken);
    return { accessToken: pair.accessToken, refreshToken: pair.refreshToken, expiresIn: pair.expiresIn };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  async sendVerificationCode(userId: string, email: string): Promise<void> {
    const code = await this.codes.issue(userId, 'EMAIL_VERIFY');
    this.mail.sendInBackground({
      to: email,
      subject: `${code} is your Nearwave code`,
      text: `Your Nearwave verification code is ${code}.\n\nIt expires in 15 minutes. If you did not create an account, ignore this email.`,
    });
  }

  async verifyEmail(user: AuthUser, code: string): Promise<void> {
    if (user.emailVerified) return;
    const result = await this.codes.consume(user.id, 'EMAIL_VERIFY', code);
    if (result !== 'ok') throw codeError(result);
    await this.prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  }

  async resendVerification(user: AuthUser): Promise<void> {
    if (user.emailVerified) throw ApiError.conflict('already_verified', 'Your email is already verified');
    await this.sendVerificationCode(user.id, user.email);
  }

  /**
   * Always answers the same way, whether or not the email exists, and does the work after
   * responding so the response time does not reveal it either.
   */
  requestPasswordReset(email: string): void {
    void (async () => {
      const userId = await this.users.findIdByEmail(email);
      if (!userId) return;
      const code = await this.codes.issue(userId, 'PASSWORD_RESET');
      await this.mail.send({
        to: email,
        subject: `${code} is your Nearwave password reset code`,
        text: `Use ${code} to reset your Nearwave password. It expires in 15 minutes.\n\nIf you did not ask for this, you can ignore this email: your password has not changed.`,
      });
    })().catch((error: unknown) => {
      if (!(error instanceof ApiError)) this.logger.error(`Password reset request failed: ${String(error)}`);
    });
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const userId = await this.users.findIdByEmail(input.email);
    if (!userId) throw codeError('invalid');
    const result = await this.codes.consume(userId, 'PASSWORD_RESET', input.code);
    if (result !== 'ok') throw codeError(result);
    await this.users.updatePasswordHash(userId, await this.hasher.hash(input.password));
    // Resetting proves control of the email address, so it also verifies it.
    await this.prisma.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
    // Sign out every device: whoever knew the old password loses access.
    await this.tokens.revokeAll(userId);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const hash = await this.users.getPasswordHash(userId);
    if (!(await this.hasher.verify(currentPassword, hash))) {
      throw ApiError.forbidden('wrong_password', 'Your current password is incorrect');
    }
    await this.users.updatePasswordHash(userId, await this.hasher.hash(newPassword));
    await this.tokens.revokeAll(userId);
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    return this.hasher.verify(password, await this.users.getPasswordHash(userId));
  }

  async issue(userId: string): Promise<AuthTokens> {
    const issued = await this.tokens.issue(userId, { method: 'password' });
    return { accessToken: issued.accessToken, refreshToken: issued.refreshToken, expiresIn: issued.expiresIn };
  }

  revokeAll(userId: string): Promise<void> {
    return this.tokens.revokeAll(userId);
  }
}

function codeError(result: 'invalid' | 'expired' | 'locked'): ApiError {
  switch (result) {
    case 'expired':
      return ApiError.badRequest('code_expired', 'This code has expired. Request a new one.');
    case 'locked':
      return ApiError.tooMany('code_locked', 'Too many wrong attempts. Request a new code.');
    default:
      return ApiError.badRequest('code_invalid', 'That code is not correct');
  }
}
