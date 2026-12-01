import { z } from 'zod';
import { LocationType } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { containsUnsafeMarkup } from '../utils/sanitize.js';

const safeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((v) => !containsUnsafeMarkup(v), 'Invalid characters detected');

export const createLocationSchema = z
  .object({
    name: safeText(1, 80),
    code: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[a-zA-Z0-9_-]+$/, 'Code must be URL-safe alphanumeric, hyphen, or underscore'),
    locationType: z.nativeEnum(LocationType).default(LocationType.TABLE),
    branchName: safeText(1, 80).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .strict();

export const batchCreateLocationSchema = z
  .object({
    prefix: safeText(1, 40),
    startNumber: z.number().int().min(1).max(9999),
    endNumber: z.number().int().min(1).max(9999),
    padLength: z.number().int().min(1).max(4).default(2),
    locationType: z.nativeEnum(LocationType).default(LocationType.TABLE),
    branchName: safeText(1, 80).nullable().optional(),
    formIdForQr: z.string().regex(OBJECT_ID_REGEX, 'Invalid formIdForQr').optional(),
  })
  .strict()
  .refine((d) => d.endNumber >= d.startNumber && d.endNumber - d.startNumber < 50, {
    message: 'Batch range must be between 1 and 50 locations at a time',
  });

export const updateLocationSchema = z
  .object({
    name: safeText(1, 80).optional(),
    locationType: z.nativeEnum(LocationType).optional(),
    branchName: safeText(1, 80).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const createQrSchema = z
  .object({
    label: safeText(1, 100),
    locationId: z.string().regex(OBJECT_ID_REGEX, 'Invalid locationId').nullable().optional(),
    locationLabel: safeText(1, 80).nullable().optional(),
  })
  .strict();

export const updateQrSchema = z
  .object({
    label: safeText(1, 100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
