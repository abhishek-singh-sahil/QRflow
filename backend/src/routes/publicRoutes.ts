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
  parseObjectId,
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

const roomParamsSchema = z.object({
  businessId: z.string().trim().min(12).max(64),
  code: z.string().trim().min(1).max(64),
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
  '/rooms/:businessId/:code',
  validate({ params: roomParamsSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(String(req.params.businessId), 'businessId');
    const code = String(req.params.code).trim().toLowerCase();

    const business = await Business.findById(bizObjId).select('name logoUrl category').lean();
    if (!business) throw Errors.notFound('Hotel property not found');

    const location = await BusinessLocation.findOne({
      businessId: bizObjId,
      code,
      archivedAt: null,
    })
      .select('name code locationType branchName isActive')
      .lean();

    if (!location || !location.isActive) {
      throw Errors.notFound('Room or table QR not found');
    }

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
  '/rooms/:businessId/:code/query',
  publicSubmissionLimiter,
  validate({ params: roomParamsSchema, body: roomQueryBodySchema }),
  asyncHandler(async (req, res) => {
    const businessId = String(req.params.businessId).trim();
    const bizObjId = parseObjectId(businessId, 'businessId');
    const code = String(req.params.code).trim().toLowerCase();

    const business = await Business.findById(bizObjId).select('name').lean();
    if (!business) throw Errors.notFound('Hotel property not found');

    const location = await BusinessLocation.findOne({
      businessId: bizObjId,
      code,
      archivedAt: null,
    })
      .select('_id name code locationType isActive')
      .lean();

    if (!location || !location.isActive) {
      throw Errors.notFound('Room or table QR not found');
    }

    const body = req.body as z.infer<typeof roomQueryBodySchema>;
    const roomLabel = location.name || code.toUpperCase();

    const queryDoc = await RoomQueryLog.create({
      businessId: bizObjId,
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
