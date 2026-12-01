import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { publicSubmissionLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as publicController from '../controllers/publicController.js';
import { publicSubmissionSchema } from '../validators/submissionValidators.js';

const uploadAttachment = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
});

const publicIdParamsSchema = z.object({
  publicId: z.string().trim().min(6).max(64).regex(/^[a-zA-Z0-9_-]+$/),
});

const logoParamsSchema = z.object({
  filename: z.string().regex(/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$/i),
});

const router = Router();

router.get('/logos/:filename', validate({ params: logoParamsSchema }), asyncHandler(publicController.servePublicLogo));
router.get('/forms/:publicId', validate({ params: publicIdParamsSchema }), asyncHandler(publicController.getPublicForm));
router.post('/forms/:publicId/submit', publicSubmissionLimiter, validate({ params: publicIdParamsSchema, body: publicSubmissionSchema }), asyncHandler(publicController.submitPublicForm));
router.post('/forms/:publicId/upload', publicSubmissionLimiter, validate({ params: publicIdParamsSchema }), uploadAttachment.single('file'), asyncHandler(publicController.uploadPublicAttachment));

export default router;
