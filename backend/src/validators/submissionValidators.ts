import { z } from 'zod';
import { FieldType, SyncStatus } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { containsUnsafeMarkup, sanitizeText } from '../utils/sanitize.js';

export const publicSubmissionSchema = z
  .object({
    answers: z.record(z.unknown()).default({}),
    qrToken: z.string().trim().max(120).optional(),
    locationCode: z.string().trim().max(64).optional(),
    consentGiven: z.boolean().default(false),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
    _hp_field: z.string().max(200).optional(),
    captchaAnswer: z.string().trim().max(32).optional(),
    captchaExpected: z.string().trim().max(128).optional(),
  })
  .strict();

export const listSubmissionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    formId: z.string().regex(OBJECT_ID_REGEX, 'Invalid formId').optional(),
    location: z.string().trim().max(80).optional(),
    syncStatus: z.nativeEnum(SyncStatus).optional(),
    search: z.string().trim().max(100).optional(),
    dateFrom: z.string().datetime().optional(),
    dateTo: z.string().datetime().optional(),
    sort: z.enum(['asc', 'desc']).default('desc'),
    includeArchived: z.enum(['true', 'false']).optional(),
  })
  .strict();

export interface PublishedFieldDef {
  key: string;
  type: FieldType;
  label: string;
  required: boolean;
  config?: {
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: string;
    options?: string[];
  };
}

export function validatePublicAnswers(
  fields: PublishedFieldDef[],
  rawAnswers: Record<string, unknown>,
):
  | { valid: true; sanitized: Record<string, unknown> }
  | { valid: false; errors: Array<{ field: string; message: string }> } {
  if (Object.keys(rawAnswers).length > fields.length + 2) {
    return {
      valid: false,
      errors: [{ field: '_form', message: 'Too many fields submitted' }],
    };
  }

  const allowedKeys = new Set(fields.map((f) => f.key));
  for (const key of Object.keys(rawAnswers)) {
    if (!allowedKeys.has(key)) {
      return {
        valid: false,
        errors: [{ field: key, message: `Unexpected field: ${key}` }],
      };
    }
  }

  const errors: Array<{ field: string; message: string }> = [];
  const sanitized: Record<string, unknown> = {};

  for (const field of fields) {
    const raw = rawAnswers[field.key];
    const isEmpty =
      raw === undefined ||
      raw === null ||
      raw === '' ||
      (Array.isArray(raw) && raw.length === 0);

    if (isEmpty) {
      if (field.required) {
        errors.push({ field: field.key, message: `${field.label} is required` });
      }
      continue;
    }

    const cfg = field.config ?? {};

    switch (field.type) {
      case FieldType.RATING: {
        const num = Number(raw);
        if (!Number.isInteger(num) || num < 1 || num > 5) {
          errors.push({ field: field.key, message: `${field.label} must be a rating from 1 to 5` });
        } else {
          sanitized[field.key] = num;
        }
        break;
      }

      case FieldType.NUMBER:
      case FieldType.GUEST_COUNT: {
        const num = Number(raw);
        const min = cfg.min ?? (field.type === FieldType.GUEST_COUNT ? 1 : -1000000);
        const max = cfg.max ?? (field.type === FieldType.GUEST_COUNT ? 500 : 1000000);
        if (!Number.isFinite(num) || num < min || num > max) {
          errors.push({
            field: field.key,
            message: `${field.label} must be between ${min} and ${max}`,
          });
        } else {
          sanitized[field.key] = num;
        }
        break;
      }

      case FieldType.YES_NO: {
        if (typeof raw === 'boolean') {
          sanitized[field.key] = raw;
        } else if (raw === 'true' || raw === 'Yes' || raw === 'yes') {
          sanitized[field.key] = true;
        } else if (raw === 'false' || raw === 'No' || raw === 'no') {
          sanitized[field.key] = false;
        } else {
          errors.push({ field: field.key, message: `${field.label} must be Yes or No` });
        }
        break;
      }

      case FieldType.CHECKBOXES: {
        if (!Array.isArray(raw)) {
          errors.push({ field: field.key, message: `${field.label} must be a list of selections` });
          break;
        }
        const options = cfg.options ?? [];
        const cleanArr: string[] = [];
        for (const item of raw) {
          if (typeof item !== 'string' || containsUnsafeMarkup(item)) {
            errors.push({ field: field.key, message: `${field.label} contains invalid selection` });
            break;
          }
          const cleaned = sanitizeText(item);
          if (options.length > 0 && !options.includes(cleaned)) {
            errors.push({ field: field.key, message: `Invalid option selected in ${field.label}` });
            break;
          }
          cleanArr.push(cleaned);
        }
        sanitized[field.key] = cleanArr;
        break;
      }

      case FieldType.DROPDOWN:
      case FieldType.RADIO:
      case FieldType.MULTIPLE_CHOICE:
      case FieldType.FOOD_PREFERENCE: {
        if (typeof raw !== 'string' || containsUnsafeMarkup(raw)) {
          errors.push({ field: field.key, message: `${field.label} contains invalid input` });
          break;
        }
        const cleaned = sanitizeText(raw);
        if (cfg.options && cfg.options.length > 0 && !cfg.options.includes(cleaned)) {
          errors.push({ field: field.key, message: `Invalid option selected for ${field.label}` });
        } else {
          sanitized[field.key] = cleaned;
        }
        break;
      }

      case FieldType.EMAIL: {
        if (typeof raw !== 'string') {
          errors.push({ field: field.key, message: `${field.label} must be a valid email` });
          break;
        }
        const parsed = z.string().trim().email().max(255).safeParse(raw);
        if (!parsed.success) {
          errors.push({ field: field.key, message: 'Please enter a valid email address' });
        } else {
          sanitized[field.key] = parsed.data.toLowerCase();
        }
        break;
      }

      case FieldType.PHONE: {
        if (typeof raw !== 'string') {
          errors.push({ field: field.key, message: `${field.label} must be a valid phone number` });
          break;
        }
        const cleaned = sanitizeText(raw);
        if (!/^[+\d][\d\s().-]{5,24}$/.test(cleaned)) {
          errors.push({ field: field.key, message: 'Please enter a valid phone number' });
        } else {
          sanitized[field.key] = cleaned;
        }
        break;
      }

      case FieldType.DATE: {
        if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
          errors.push({ field: field.key, message: `${field.label} must be a valid date (YYYY-MM-DD)` });
        } else {
          sanitized[field.key] = raw.trim();
        }
        break;
      }

      case FieldType.TIME: {
        if (typeof raw !== 'string' || !/^\d{2}:\d{2}(:\d{2})?$/.test(raw.trim())) {
          errors.push({ field: field.key, message: `${field.label} must be a valid time (HH:MM)` });
        } else {
          sanitized[field.key] = raw.trim();
        }
        break;
      }

      case FieldType.FILE_UPLOAD: {
        if (typeof raw === 'string' && raw.length <= 200) {
          sanitized[field.key] = sanitizeText(raw);
        }
        break;
      }

      default: {
        if (typeof raw !== 'string') {
          errors.push({ field: field.key, message: `${field.label} must be text` });
          break;
        }
        if (containsUnsafeMarkup(raw)) {
          errors.push({ field: field.key, message: `${field.label} contains disallowed HTML or script` });
          break;
        }
        const cleaned = sanitizeText(raw);
        const minLen = cfg.minLength ?? 0;
        const maxLen = cfg.maxLength ?? (field.type === FieldType.LONG_TEXT ? 4000 : 300);
        if (cleaned.length < minLen || cleaned.length > maxLen) {
          errors.push({
            field: field.key,
            message: `${field.label} must be between ${minLen} and ${maxLen} characters`,
          });
          break;
        }
        if (cfg.pattern) {
          try {
            const regex = new RegExp(cfg.pattern);
            if (!regex.test(cleaned)) {
              errors.push({ field: field.key, message: `${field.label} format is invalid` });
              break;
            }
          } catch {
            // Ignore malformed admin regex safely
          }
        }
        sanitized[field.key] = cleaned;
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, sanitized };
}
