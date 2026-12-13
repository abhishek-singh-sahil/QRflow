import { Router } from 'express';
import multer from 'multer';
import { AppModule, MembershipRole } from '../types/enums.js';
import { requireAuth, requireModule, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/formValidators.js';
import {
  listWhatsAppLeadsQuerySchema,
  updateWhatsAppConfigSchema,
} from '../validators/whatsappValidators.js';
import * as whatsappController from '../controllers/whatsappController.js';

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();
router.use(requireAuth, requireModule(AppModule.WHATSAPP));

router.get('/config', asyncHandler(whatsappController.getConfig));
router.get('/dotpe/templates', asyncHandler(whatsappController.listDotPeTemplates));
router.put('/config', requireRole(MembershipRole.OWNER), validate({ body: updateWhatsAppConfigSchema }), asyncHandler(whatsappController.updateConfig));
router.post('/greeting-image', requireRole(MembershipRole.OWNER), uploadImage.single('image'), asyncHandler(whatsappController.uploadGreetingImage));
router.post('/qr/regenerate', requireRole(MembershipRole.OWNER), asyncHandler(whatsappController.regenerateQr));
router.get('/qr/download', asyncHandler(whatsappController.downloadQr));
router.get('/stats', asyncHandler(whatsappController.getStats));
router.get('/leads', validate({ query: listWhatsAppLeadsQuerySchema }), asyncHandler(whatsappController.listLeads));
router.post('/leads/:id/retry-sync', validate({ params: idParamSchema }), asyncHandler(whatsappController.retrySync));
router.post('/sync-unsynced', asyncHandler(whatsappController.syncUnsynced));
router.post('/create-sheet', requireRole(MembershipRole.OWNER), asyncHandler(whatsappController.createSheet));

export default router;
