import { Router } from 'express';
import { z } from 'zod';
import { MembershipRole } from '../types/enums.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as googleController from '../controllers/googleController.js';

const createSpreadsheetSchema = z
  .object({
    title: z.string().trim().min(2).max(150),
    sheetName: z.string().trim().min(1).max(80).default('Submissions'),
  })
  .strict();

const validateSpreadsheetSchema = z
  .object({
    spreadsheetIdOrUrl: z.string().trim().min(10).max(500),
    sheetName: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

const router = Router();

router.get('/google/callback', asyncHandler(googleController.googleCallback));

router.get('/google/connect', requireAuth, requireRole(MembershipRole.OWNER), asyncHandler(googleController.connectGoogle));
router.get('/google/status', requireAuth, asyncHandler(googleController.googleStatus));
router.post('/google/disconnect', requireAuth, requireRole(MembershipRole.OWNER), asyncHandler(googleController.disconnectGoogle));
router.get('/google/spreadsheets', requireAuth, asyncHandler(googleController.listSpreadsheets));
router.get('/google/spreadsheets/:spreadsheetId/tabs', requireAuth, asyncHandler(googleController.getSpreadsheetTabs));
router.post('/google/spreadsheets', requireAuth, validate({ body: createSpreadsheetSchema }), asyncHandler(googleController.createSpreadsheet));
router.post('/google/validate-spreadsheet', requireAuth, validate({ body: validateSpreadsheetSchema }), asyncHandler(googleController.validateSpreadsheet));

export default router;
