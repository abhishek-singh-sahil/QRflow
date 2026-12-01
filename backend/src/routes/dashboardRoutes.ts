import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as dashboardController from '../controllers/dashboardController.js';

const router = Router();
router.use(requireAuth);

router.get('/stats', asyncHandler(dashboardController.getStats));
router.get('/activity', asyncHandler(dashboardController.getActivity));

export default router;
