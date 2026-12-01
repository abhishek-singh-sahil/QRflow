import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  meta?: Record<string, string>;
}

const capturedTestEmails: OutgoingEmail[] = [];

export function getCapturedTestEmails(): OutgoingEmail[] {
  return capturedTestEmails;
}

export function clearCapturedTestEmails(): void {
  capturedTestEmails.length = 0;
}

export async function sendEmail(mail: OutgoingEmail): Promise<void> {
  if (env.isTest || process.env.NODE_ENV === 'test') {
    capturedTestEmails.push(mail);
    return;
  }

  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return;
  }

  logger.info(
    { subject: mail.subject, mode: 'smtp-not-configured' },
    'Email delivery skipped because SMTP is not configured',
  );
}
