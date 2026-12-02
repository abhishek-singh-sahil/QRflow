import rateLimit from 'express-rate-limit';
import type { Request } from 'express';
import { env } from '../config/env.js';

function clientIpKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 180,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.auth ? `user:${req.auth.userId}` : `ip:${clientIpKey(req)}`,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down.',
    },
  },
});

export const strictAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 200 : 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `auth:${clientIpKey(req)}:${String(req.body?.email ?? '').toLowerCase()}`,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
    },
  },
});

export const publicSubmissionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 100 : 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `pub:${clientIpKey(req)}:${req.params.publicId ?? req.params.slug ?? 'none'}`,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many submissions from this connection. Please try again in a minute.',
    },
  },
});
