import { z } from 'zod';
import { SyncStatus } from '../types/enums.js';
import { containsUnsafeMarkup } from '../utils/sanitize.js';

const safeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !containsUnsafeMarkup(v), 'Invalid characters detected');

export const updateWhatsAppConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    businessName: safeText(2, 120).optional(),
    whatsappNumber: z
      .string()
      .trim()
      .max(24)
      .refine(
        (v) => v === '' || /^[+\d][\d\s-]{6,22}$/.test(v),
        'Enter a valid WhatsApp number with country code (e.g. +919876543210)',
      )
      .optional(),
    defaultMessage: safeText(1, 1000).optional(),
    autoReplyEnabled: z.boolean().optional(),
    autoReplyMessage: safeText(1, 1000).optional(),
    autoReplyImageUrl: z
      .union([z.string().trim().url().max(500), z.literal(''), z.null()])
      .optional(),
    autoReplyButtonText: safeText(1, 20).optional(),
    autoReplySequence: z
      .array(
        z.object({
          delayValue: z.coerce.number().int().min(1).max(1440),
          delayUnit: z.enum(['MINUTES', 'HOURS']).default('MINUTES'),
          message: safeText(1, 1000),
          includeOfferLink: z.boolean().default(true),
        }),
      )
      .max(10)
      .optional(),
    autoReplyCustomUrl: z
      .union([z.string().trim().url().max(500), z.literal(''), z.null()])
      .optional(),
    provider: z.enum(['META', 'DOTPE']).optional(),
    dotpeWabaNumber: z.string().trim().max(24).nullable().optional(),
    dotpeApiKey: z.string().trim().max(512).nullable().optional(),
    clearDotpeApiKey: z.boolean().optional(),
    dotpeUseTemplate: z.boolean().optional(),
    dotpeTemplateName: z.string().trim().max(160).nullable().optional(),
    dotpeTemplateLanguage: z.string().trim().max(32).nullable().optional(),
    dotpeTemplateHeaderParam: z.string().trim().max(1000).nullable().optional(),
    dotpeTemplateBodyParams: z.array(z.string().trim().max(500)).max(20).optional(),
    webhookVerifyToken: safeText(8, 128).optional(),
    phoneNumberId: z.string().trim().max(80).nullable().optional(),
    wabaId: z.string().trim().max(80).nullable().optional(),
    appSecret: z.string().trim().max(256).nullable().optional(),
    accessToken: z.string().trim().max(512).nullable().optional(),
    clearAppSecret: z.boolean().optional(),
    clearAccessToken: z.boolean().optional(),
    spreadsheetIdOrUrl: z.string().trim().max(500).nullable().optional(),
    spreadsheetTitle: safeText(0, 200).nullable().optional(),
    spreadsheetUrl: z.string().url().nullable().optional(),
    sheetName: safeText(1, 100).optional(),
  })
  .strict();

export const listWhatsAppLeadsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    syncStatus: z.nativeEnum(SyncStatus).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();
