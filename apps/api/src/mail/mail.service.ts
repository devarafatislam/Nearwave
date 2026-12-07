import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Transactional email. `MAIL_DRIVER=log` prints messages to the server log for local development
 * (the env schema refuses it in production); `smtp` delivers through `SMTP_URL`.
 */
@Injectable()
export class MailService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MailService.name);
  private readonly transport?: Transporter;

  constructor(@Inject(ENV) private readonly env: Env) {
    if (env.MAIL_DRIVER === 'smtp' && env.SMTP_URL) this.transport = nodemailer.createTransport(env.SMTP_URL);
  }

  /** Says at startup where emails go, and checks the SMTP login so a wrong password shows up at once. */
  onApplicationBootstrap() {
    if (!this.transport) {
      if (this.env.NODE_ENV === 'development') {
        this.logger.warn('MAIL_DRIVER=log: emails (verification codes) are printed in this console, not sent. Set MAIL_DRIVER=smtp and SMTP_URL to send them.');
      }
      return;
    }
    this.transport.verify().then(
      () => this.logger.log(`SMTP login OK: emails are sent from ${this.env.MAIL_FROM}`),
      (error: unknown) => this.logger.error(`SMTP login failed, emails cannot be sent: ${String(error)}`),
    );
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transport) {
      this.logger.log(`[dev mail] to=${message.to} subject="${message.subject}"\n${message.text}`);
      return;
    }
    await this.transport.sendMail({ from: this.env.MAIL_FROM, ...message });
  }

  /** Fire-and-forget: a mail outage must not fail the request or reveal anything to the caller. */
  sendInBackground(message: MailMessage): void {
    this.send(message).catch((error: unknown) => this.logger.error(`Mail delivery failed: ${String(error)}`));
  }
}
