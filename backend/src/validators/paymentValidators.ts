import { z } from 'zod';
import { PaymentStatus, SyncStatus } from '../types/enums.js';
import { containsUnsafeMarkup } from '../utils/sanitize.js';

const safeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !containsUnsafeMarkup(v), 'Invalid characters detected');

export const upiIdRegex = /^[a-zA-Z0-9._-]{2,80}@[a-zA-Z0-9.-]{2,64}$/;

export const updatePaymentConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    businessName: safeText(2, 120).optional(),
    upiId: z
      .string()
      .trim()
      .max(120)
      .refine((v) => v === '' || upiIdRegex.test(v), 'Enter a valid UPI ID (e.g. merchant@okaxis)')
      .optional(),
    upiPayeeName: safeText(0, 120).optional(),
    entryFeeAmount: z.number().min(1).max(100000).optional(),
    allowCustomAmount: z.boolean().optional(),
    pageHeading: safeText(2, 160).optional(),
    pageDescription: safeText(0, 500).optional(),
    spreadsheetIdOrUrl: z.string().trim().max(500).nullable().optional(),
    spreadsheetTitle: safeText(0, 200).nullable().optional(),
    spreadsheetUrl: z.string().url().nullable().optional(),
    sheetName: safeText(1, 100).optional(),
  })
  .strict();

export const publicPaymentSubmitSchema = z
  .object({
    customerName: safeText(2, 120),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^[+\d][\d\s().-]{7,20}$/, 'Enter a valid mobile number'),
    amount: z.number().min(1).max(100000).optional(),
    qrToken: z.string().trim().max(120).optional(),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
    _hp_field: z.string().max(200).optional(),
  })
  .strict();

export const updatePaymentStatusSchema = z
  .object({
    paymentStatus: z.enum([PaymentStatus.PAID, PaymentStatus.NOT_PAID, PaymentStatus.PENDING_MANUAL_VERIFICATION]),
  })
  .strict();

export const listPaymentSubmissionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    paymentStatus: z.nativeEnum(PaymentStatus).optional(),
    syncStatus: z.nativeEnum(SyncStatus).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();
