import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Mitigates CSRF on cookie-authenticated state-changing requests by verifying
 * Origin/Referer against the explicit allowedOrigins allowlist.
 * Requests without a browser Origin (e.g. non-browser API tests) still require
 * valid cookies/Bearer auth or X-Requested-With when Origin is present.
 */
export function csrfOriginGuard(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Public form submissions can come from any QR scan origin; they use honeypot,
  // idempotency keys, and rate limiting instead of session cookies.
  if (req.path.startsWith('/api/public/')) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin) {
    if (!env.allowedOrigins.includes(origin)) {
      return next(Errors.forbidden('Origin not allowed'));
    }
    return next();
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!env.allowedOrigins.includes(refOrigin)) {
        return next(Errors.forbidden('Referer origin not allowed'));
      }
    } catch {
      return next(Errors.forbidden('Invalid referer header'));
    }
  }

  next();
}
