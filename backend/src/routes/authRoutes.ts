import { Router } from 'express';
import { MembershipRole } from '../types/enums.js';
import * as authController from '../controllers/authController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { strictAuthLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addStaffSchema,
  createBusinessSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  switchBusinessSchema,
  updateBusinessSchema,
  verifyEmailSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', strictAuthLimiter, validate({ body: registerSchema }), asyncHandler(authController.register));
router.post('/login', strictAuthLimiter, validate({ body: loginSchema }), asyncHandler(authController.login));
router.get('/google/status', asyncHandler(authController.googleLoginStatus));
router.get('/google', strictAuthLimiter, asyncHandler(authController.googleLoginStart));
router.get('/google/callback', asyncHandler(authController.googleLoginCallback));
router.post('/google/exchange', strictAuthLimiter, asyncHandler(authController.googleLoginExchange));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', requireAuth, asyncHandler(authController.logout));
router.post('/revoke-all', requireAuth, asyncHandler(authController.revokeAllSessions));
router.post('/forgot-password', strictAuthLimiter, validate({ body: forgotPasswordSchema }), asyncHandler(authController.forgotPassword));
router.post('/reset-password', strictAuthLimiter, validate({ body: resetPasswordSchema }), asyncHandler(authController.resetPassword));
router.post('/verify-email', validate({ body: verifyEmailSchema }), asyncHandler(authController.verifyEmail));

router.get('/me', requireAuth, asyncHandler(authController.me));
router.post('/switch-business', requireAuth, validate({ body: switchBusinessSchema }), asyncHandler(authController.switchBusiness));
router.post('/businesses', requireAuth, validate({ body: createBusinessSchema }), asyncHandler(authController.createBusiness));
router.put('/business', requireAuth, requireRole(MembershipRole.OWNER), validate({ body: updateBusinessSchema }), asyncHandler(authController.updateCurrentBusiness));
router.get('/team', requireAuth, asyncHandler(authController.listTeamMembers));
router.post('/team', requireAuth, requireRole(MembershipRole.OWNER), validate({ body: addStaffSchema }), asyncHandler(authController.addTeamMember));

export default router;
