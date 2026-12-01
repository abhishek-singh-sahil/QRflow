import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';
import { assertSafeObject } from '../utils/sanitize.js';
import { Errors } from '../utils/errors.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      assertSafeObject(req.body);
      assertSafeObject(req.query);
      assertSafeObject(req.params);

      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden object key')) {
        return next(Errors.badRequest('Invalid input keys detected'));
      }
      next(err);
    }
  };
}
