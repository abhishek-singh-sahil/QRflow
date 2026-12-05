import { Router } from 'express';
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

const router = Router();
router.use(requireAuth, requireModule(AppModule.WHATSAPP));

router.get('/config', asyncHandler(whatsappController.getConfig));
router.put('/config', requireRole(MembershipRole.OWNER), validate({ body: updateWhatsAppConfigSchema }), asyncHandler(whatsappController.updateConfig));
router.post('/qr/regenerate', requireRole(MembershipRole.OWNER), asyncHandler(whatsappController.regenerateQr));
router.get('/qr/download', asyncHandler(whatsappController.downloadQr));
router.get('/stats', asyncHandler(whatsappController.getStats));
router.get('/leads', validate({ query: listWhatsAppLeadsQuerySchema }), asyncHandler(whatsappController.listLeads));
router.post('/leads/:id/retry-sync', validate({ params: idParamSchema }), asyncHandler(whatsappController.retrySync));
router.post('/sync-unsynced', asyncHandler(whatsappController.syncUnsynced));
router.post('/create-sheet', requireRole(MembershipRole.OWNER), asyncHandler(whatsappController.createSheet));

export default router;
