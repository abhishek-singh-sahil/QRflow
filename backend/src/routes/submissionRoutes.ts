import { Router } from 'express';
import { z } from 'zod';
import { AppModule } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as submissionController from '../controllers/submissionController.js';
import { idParamSchema } from '../validators/formValidators.js';
import { listSubmissionsQuerySchema } from '../validators/submissionValidators.js';

const attachmentParamsSchema = z.object({
  id: z.string().regex(OBJECT_ID_REGEX, 'Invalid submission id'),
  filename: z.string().regex(/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp|pdf)$/i),
});

const router = Router();
router.use(requireAuth, requireModule(AppModule.FORM));

router.get('/', validate({ query: listSubmissionsQuerySchema }), asyncHandler(submissionController.listSubmissions));
router.get('/export', asyncHandler(submissionController.exportCsv));
router.get('/:id', validate({ params: idParamSchema }), asyncHandler(submissionController.getSubmission));
router.post('/:id/archive', validate({ params: idParamSchema }), asyncHandler(submissionController.archiveSubmission));
router.post('/:id/retry-sync', validate({ params: idParamSchema }), asyncHandler(submissionController.retrySync));
router.get('/:id/attachments/:filename', validate({ params: attachmentParamsSchema }), asyncHandler(submissionController.downloadAttachment));

export default router;
