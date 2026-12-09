import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_URL: z.string().url().default('http://localhost:5173'),
  API_URL: z.string().url().default('http://localhost:4000'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  MONGODB_URI: z
    .string()
    .min(1)
    .default('mongodb://127.0.0.1:27017/qrflow?replicaSet=rs0'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev-only-jwt-access-secret-replace-in-production-0001'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev-only-jwt-refresh-secret-replace-in-production-0002'),
  COOKIE_SECRET: z
    .string()
    .min(32)
    .default('dev-only-cookie-secret-replace-in-production-00000003'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .length(64)
    .regex(/^[0-9a-fA-F]{64}$/)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z
    .string()
    .default('http://localhost:4000/api/integrations/google/callback'),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional().default(''),
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional().default(''),

  WHATSAPP_APP_SECRET: z.string().optional().default(''),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_WABA_ID: z.string().optional().default(''),
  RECEPTION_DESKTOP_KEY: z.string().optional().default(''),
  RECEPTION_EXE_URL: z.string().optional().default(''),
  ESAVENUE_API_URL: z.string().optional().default(''),
  ESAVENUE_API_KEY: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().optional().default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('QRFlow Hospitality <no-reply@qrflow.local>'),

  UPLOAD_DIR: z.string().default(path.resolve(process.cwd(), 'uploads')),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(25).default(5),
  SYNC_WORKER_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
});

export function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === 'production') {
    const devDefaults = [
      'dev-only-jwt-access-secret',
      'dev-only-jwt-refresh-secret',
      'dev-only-cookie-secret',
      '0123456789abcdef0123456789abcdef',
    ];
    for (const prefix of devDefaults) {
      if (
        data.JWT_ACCESS_SECRET.startsWith(prefix) ||
        data.JWT_REFRESH_SECRET.startsWith(prefix) ||
        data.COOKIE_SECRET.startsWith(prefix) ||
        data.TOKEN_ENCRYPTION_KEY.startsWith(prefix)
      ) {
        throw new Error('Production environment cannot use default development secrets.');
      }
    }
  }

  const rawOrigins = data.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  try {
    const appOrigin = new URL(data.APP_URL).origin;
    if (!rawOrigins.includes(appOrigin)) {
      rawOrigins.push(appOrigin);
    }
  } catch {
    // Ignore invalid URL (already validated by Zod)
  }

  return {
    ...data,
    APP_URL: data.APP_URL.replace(/\/+$/, ''),
    API_URL: data.API_URL.replace(/\/+$/, ''),
    allowedOrigins: rawOrigins,
    isProduction: data.NODE_ENV === 'production',
    isTest: data.NODE_ENV === 'test',
    googleConfigured: Boolean(data.GOOGLE_CLIENT_ID && data.GOOGLE_CLIENT_SECRET),
    googleServiceAccountConfigured: Boolean(
      data.GOOGLE_SERVICE_ACCOUNT_EMAIL && data.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
    ),
    whatsappWebhookConfigured: Boolean(data.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
    whatsappCloudConfigured: Boolean(
      data.WHATSAPP_ACCESS_TOKEN && data.WHATSAPP_PHONE_NUMBER_ID,
    ),
  };
}

export const env = loadEnv();
