import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AppModule, MembershipRole } from '../types/enums.js';
import { OBJECT_ID_REGEX } from '../models/schemaHelpers.js';
import { requireAuth, requireModule, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as formController from '../controllers/formController.js';
import {
  createFormSchema,
  idParamSchema,
  listFormsQuerySchema,
  updateFormSchema,
} from '../validators/formValidators.js';
import { createQrSchema, updateQrSchema } from '../validators/locationValidators.js';

const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

const syncSettingsSchema = z
  .object({
    spreadsheetId: z.string().trim().min(5).max(500),
    spreadsheetTitle: z.string().trim().min(1).max(200).optional(),
    spreadsheetUrl: z.string().url().nullable().optional(),
    sheetName: z.string().trim().min(1).max(100).default('Submissions'),
    isActive: z.boolean().optional(),
  })
  .strict();

const qrParamsSchema = z.object({
  id: z.string().regex(OBJECT_ID_REGEX, 'Invalid form id'),
  qrId: z.string().regex(OBJECT_ID_REGEX, 'Invalid qrId'),
});

const router = Router();
router.use(requireAuth, requireModule(AppModule.FORM));

router.get('/', validate({ query: listFormsQuerySchema }), asyncHandler(formController.listForms));
router.post('/', validate({ body: createFormSchema }), asyncHandler(formController.createForm));
router.post('/business-logo', requireRole(MembershipRole.OWNER), uploadLogo.single('logo'), asyncHandler(formController.uploadBusinessLogo));

router.get('/:id', validate({ params: idParamSchema }), asyncHandler(formController.getForm));
router.put('/:id', validate({ params: idParamSchema, body: updateFormSchema }), asyncHandler(formController.updateForm));
router.delete('/:id', requireRole(MembershipRole.OWNER), validate({ params: idParamSchema }), asyncHandler(formController.deleteForm));

router.post('/:id/publish', validate({ params: idParamSchema }), asyncHandler(formController.publishForm));
router.post('/:id/deactivate', validate({ params: idParamSchema }), asyncHandler(formController.deactivateForm));
router.post('/:id/archive', validate({ params: idParamSchema }), asyncHandler(formController.archiveForm));
router.post('/:id/duplicate', validate({ params: idParamSchema }), asyncHandler(formController.duplicateForm));
router.post('/:id/logo', validate({ params: idParamSchema }), uploadLogo.single('logo'), asyncHandler(formController.uploadFormLogo));

router.get('/:id/qr', validate({ params: idParamSchema }), asyncHandler(formController.getFormQr));
router.post('/:id/qr', validate({ params: idParamSchema, body: createQrSchema }), asyncHandler(formController.createFormQr));
router.post('/:id/qr/regenerate', validate({ params: idParamSchema }), asyncHandler(formController.regenerateFormQr));
router.put('/:id/qr/:qrId', validate({ params: qrParamsSchema, body: updateQrSchema }), asyncHandler(formController.updateFormQr));
router.get('/:id/qr/:qrId/download', validate({ params: qrParamsSchema }), asyncHandler(formController.downloadQrAsset));

router.post('/:id/sync-settings', validate({ params: idParamSchema, body: syncSettingsSchema }), asyncHandler(formController.configureSyncSettings));

export default router;
