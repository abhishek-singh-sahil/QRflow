import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as whatsappController from '../controllers/whatsappController.js';

const router = Router();

router.get('/whatsapp', asyncHandler(whatsappController.verifyWebhook));
router.post('/whatsapp', asyncHandler(whatsappController.receiveWebhook));
router.get('/whatsapp/:slug', asyncHandler(whatsappController.verifyWebhook));
router.post('/whatsapp/:slug', asyncHandler(whatsappController.receiveWebhook));

export default router;
