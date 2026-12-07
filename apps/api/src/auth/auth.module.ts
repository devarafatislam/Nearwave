import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';
import { VerificationCodesService } from './verification-codes.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { MailService } from '../mail/mail.service.js';

/** Credentials, tokens and codes. The authentication guard itself is registered in AppModule. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuth,
    PrismaRefreshTokenStore,
    VerificationCodesService,
    UsersRepository,
    MailService,
  ],
  exports: [AuthService, UsersRepository, MailService],
})
export class AuthModule {}
