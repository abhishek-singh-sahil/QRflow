import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { publicSubmissionLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import {
  Business,
  BusinessLocation,
  RoomQueryLog,
} from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';
import * as publicController from '../controllers/publicController.js';
import * as whatsappController from '../controllers/whatsappController.js';
import { buildRoomQueryPrintSlipPayload } from '../services/receptionAutomationService.js';

const slugParamsSchema = z.object({
  slug: z.string().trim().min(6).max(64).regex(/^[a-zA-Z0-9_-]+$/),
});

const logoParamsSchema = z.object({
  filename: z.string().regex(/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$/i),
});

const roomTokenParamsSchema = z.object({
  token: z.string().trim().min(10).max(64).regex(/^[a-zA-Z0-9_-]+$/),
});

const roomVerifySchema = z
  .object({
    last4: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit phone suffix'),
  })
  .strict();

const roomQueryBodySchema = z
  .object({
    category: z
      .enum(['Room Service', 'Housekeeping', 'Maintenance', 'Reception', 'General'])
      .default('General'),
    message: z.string().trim().min(1).max(600),
    inputType: z.enum(['preset', 'voice', 'typed']).default('typed'),
    guestName: z.string().trim().max(120).optional(),
    guestPhone: z.string().trim().max(32).optional(),
    verifyToken: z.string().trim().optional(),
  })
  .strict();

function signRoomVerifyToken(payload: { qrToken: string; bookingId: string; exp: number }): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyRoomTokenSignature(
  tokenStr: string,
  expectedQrToken: string,
  expectedBookingId: string,
): boolean {
  const parts = tokenStr.split('.');
  if (parts.length !== 2) return false;
  const [data, sig] = parts;
  if (!data || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(data).digest('base64url');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      qrToken?: string;
      bookingId?: string;
      exp?: number;
    };
    if (parsed.qrToken !== expectedQrToken) return false;
    if (parsed.bookingId !== expectedBookingId) return false;
    if (!parsed.exp || parsed.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function isRoomCurrentlyCheckedIn(location: {
  activeBookingId?: any;
  assignedGuestPhone?: string | null;
  assignedCheckOutAt?: Date | null;
}): boolean {
  if (!location.activeBookingId || !location.assignedGuestPhone) return false;
  if (location.assignedCheckOutAt && new Date(location.assignedCheckOutAt).getTime() <= Date.now()) {
    return false;
  }
  return true;
}

const router = Router();

router.get(
  '/logos/:filename',
  validate({ params: logoParamsSchema }),
  asyncHandler(publicController.servePublicLogo),
);

router.get(
  '/whatsapp/:slug',
  validate({ params: slugParamsSchema }),
  asyncHandler(whatsappController.getPublicWhatsApp),
);

router.get(
  '/rooms/:token',
  validate({ params: roomTokenParamsSchema }),
  asyncHandler(async (req, res) => {
    const token = String(req.params.token).trim();

    const location = await BusinessLocation.findOne({
      qrToken: token,
      isActive: true,
      archivedAt: null,
    })
      .select('businessId name code locationType branchName activeBookingId assignedGuestPhone assignedCheckOutAt')
      .lean();

    if (!location) {
      throw Errors.notFound('Room QR not found');
    }

    const business = await Business.findById(location.businessId)
      .select('name logoUrl category')
      .lean();
    if (!business) throw Errors.notFound('Hotel property not found');

    const checkedIn = isRoomCurrentlyCheckedIn(location);

    res.json({
      checkedIn,
      requiresPhoneVerification: checkedIn,
      checkOutAt: checkedIn && location.assignedCheckOutAt ? location.assignedCheckOutAt : null,
      business: {
        id: String(business._id),
        name: business.name,
        logoUrl: business.logoUrl || null,
        category: business.category,
      },
      location: {
        id: String(location._id),
        name: location.name,
        code: location.code,
        locationType: location.locationType,
        branchName: location.branchName || null,
      },
    });
  }),
);

router.post(
  '/rooms/:token/verify',
  publicSubmissionLimiter,
  validate({ params: roomTokenParamsSchema, body: roomVerifySchema }),
  asyncHandler(async (req, res) => {
    const token = String(req.params.token).trim();
    const { last4 } = req.body as z.infer<typeof roomVerifySchema>;

    const location = await BusinessLocation.findOne({
      qrToken: token,
      isActive: true,
      archivedAt: null,
    })
      .select('_id activeBookingId assignedGuestPhone assignedCheckOutAt')
      .lean();

    if (!location) throw Errors.notFound('Room QR not found');
    if (!isRoomCurrentlyCheckedIn(location)) {
      throw Errors.forbidden('Check-in required. Please contact reception.');
    }

    const phoneDigits = String(location.assignedGuestPhone || '').replace(/\D/g, '');
    if (phoneDigits.length < 4 || phoneDigits.slice(-4) !== last4) {
      throw Errors.forbidden('Validation failed. Last 4 digits do not match your booking phone number.');
    }

    const exp = location.assignedCheckOutAt
      ? new Date(location.assignedCheckOutAt).getTime()
      : Date.now() + 24 * 60 * 60 * 1000;

    const verifyToken = signRoomVerifyToken({
      qrToken: token,
      bookingId: String(location.activeBookingId),
      exp,
    });

    res.json({ verified: true, verifyToken, expiresAt: new Date(exp).toISOString() });
  }),
);

router.post(
  '/rooms/:token/query',
  publicSubmissionLimiter,
  validate({ params: roomTokenParamsSchema, body: roomQueryBodySchema }),
  asyncHandler(async (req, res) => {
    const token = String(req.params.token).trim();
    const body = req.body as z.infer<typeof roomQueryBodySchema>;

    const location = await BusinessLocation.findOne({
      qrToken: token,
      isActive: true,
      archivedAt: null,
    })
      .select('_id businessId name code activeBookingId assignedGuestName assignedGuestPhone assignedCheckOutAt')
      .lean();

    if (!location) {
      throw Errors.notFound('Room QR not found');
    }

    if (!isRoomCurrentlyCheckedIn(location)) {
      throw Errors.forbidden('Room is not checked in. Please contact reception.');
    }

    const headerToken =
      typeof req.headers['x-room-verify-token'] === 'string'
        ? req.headers['x-room-verify-token']
        : body.verifyToken || '';

    if (
      !headerToken ||
      !verifyRoomTokenSignature(headerToken, token, String(location.activeBookingId))
    ) {
      throw Errors.forbidden('Phone verification required before sending room requests.');
    }

    const businessId = String(location.businessId);
    const roomLabel = location.name || location.code.toUpperCase();

    const queryDoc = await RoomQueryLog.create({
      businessId: location.businessId,
      locationId: location._id,
      roomNumber: roomLabel,
      category: body.category,
      message: body.message,
      inputType: body.inputType,
      guestName: body.guestName || location.assignedGuestName || null,
      guestPhone: body.guestPhone || location.assignedGuestPhone || null,
      voiceAnnounced: false,
      printed: false,
      status: 'NEW',
    });

    const payload = queryDoc.toJSON();
    emitToBusiness(businessId, 'room:query-created', payload);
    emitToBusiness(businessId, 'room:query-voice', {
      id: queryDoc.id,
      businessId,
      roomNumber: roomLabel,
      guestName: queryDoc.guestName || location.assignedGuestName || 'Guest',
      category: body.category,
      message: body.message,
      createdAt: queryDoc.createdAt.toISOString(),
    });

    if (body.inputType === 'voice' || body.inputType === 'typed') {
      const printPayload = await buildRoomQueryPrintSlipPayload(queryDoc);
      emitToBusiness(businessId, 'room:query-print', printPayload);
    }

    res.status(201).json({ item: payload });
  }),
);

export default router;
