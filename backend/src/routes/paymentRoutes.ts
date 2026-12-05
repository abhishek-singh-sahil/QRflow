import { Router } from 'express';
import { AppModule, MembershipRole } from '../types/enums.js';
import { requireAuth, requireModule, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/formValidators.js';
import {
  listPaymentSubmissionsQuerySchema,
  updatePaymentConfigSchema,
  updatePaymentStatusSchema,
} from '../validators/paymentValidators.js';
import * as paymentController from '../controllers/paymentController.js';

const router = Router();
router.use(requireAuth, requireModule(AppModule.PAYMENT));

router.get('/config', asyncHandler(paymentController.getConfig));
router.put('/config', requireRole(MembershipRole.OWNER), validate({ body: updatePaymentConfigSchema }), asyncHandler(paymentController.updateConfig));
router.post('/qr/regenerate', requireRole(MembershipRole.OWNER), asyncHandler(paymentController.regenerateQr));
router.get('/qr/download', asyncHandler(paymentController.downloadQr));
router.get('/stats', asyncHandler(paymentController.getStats));
router.get('/submissions', validate({ query: listPaymentSubmissionsQuerySchema }), asyncHandler(paymentController.listSubmissions));
router.patch('/submissions/:id/status', validate({ params: idParamSchema, body: updatePaymentStatusSchema }), asyncHandler(paymentController.updateStatus));
router.post('/submissions/:id/retry-sync', validate({ params: idParamSchema }), asyncHandler(paymentController.retrySync));
router.post('/sync-unsynced', asyncHandler(paymentController.syncUnsynced));
router.post('/create-sheet', requireRole(MembershipRole.OWNER), asyncHandler(paymentController.createSheet));

export default router;
