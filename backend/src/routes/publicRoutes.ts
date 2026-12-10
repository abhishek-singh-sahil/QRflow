import { Router } from 'express';
import { z } from 'zod';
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

const slugParamsSchema = z.object({
  slug: z.string().trim().min(6).max(64).regex(/^[a-zA-Z0-9_-]+$/),
});

const logoParamsSchema = z.object({
  filename: z.string().regex(/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp)$/i),
});

const roomTokenParamsSchema = z.object({
  token: z.string().trim().min(10).max(64).regex(/^[a-zA-Z0-9_-]+$/),
});

const roomQueryBodySchema = z
  .object({
    category: z
      .enum(['Room Service', 'Housekeeping', 'Maintenance', 'Reception', 'General'])
      .default('General'),
    message: z.string().trim().min(1).max(600),
    guestName: z.string().trim().max(120).optional(),
    guestPhone: z.string().trim().max(32).optional(),
  })
  .strict();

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
      .select('businessId name code locationType branchName')
      .lean();

    if (!location) {
      throw Errors.notFound('Room or table QR not found');
    }

    const business = await Business.findById(location.businessId)
      .select('name logoUrl category')
      .lean();
    if (!business) throw Errors.notFound('Hotel property not found');

    res.json({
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
  '/rooms/:token/query',
  publicSubmissionLimiter,
  validate({ params: roomTokenParamsSchema, body: roomQueryBodySchema }),
  asyncHandler(async (req, res) => {
    const token = String(req.params.token).trim();

    const location = await BusinessLocation.findOne({
      qrToken: token,
      isActive: true,
      archivedAt: null,
    })
      .select('_id businessId name code')
      .lean();

    if (!location) {
      throw Errors.notFound('Room or table QR not found');
    }

    const businessId = String(location.businessId);
    const body = req.body as z.infer<typeof roomQueryBodySchema>;
    const roomLabel = location.name || location.code.toUpperCase();

    const queryDoc = await RoomQueryLog.create({
      businessId: location.businessId,
      locationId: location._id,
      roomNumber: roomLabel,
      category: body.category,
      message: body.message,
      guestName: body.guestName || null,
      guestPhone: body.guestPhone || null,
      voiceAnnounced: false,
      status: 'NEW',
    });

    const payload = queryDoc.toJSON();
    emitToBusiness(businessId, 'room:query-created', payload);
    emitToBusiness(businessId, 'room:query-voice', {
      id: queryDoc.id,
      businessId,
      roomNumber: roomLabel,
      category: body.category,
      message: body.message,
      createdAt: queryDoc.createdAt.toISOString(),
    });

    res.status(201).json({ item: payload });
  }),
);

export default router;
