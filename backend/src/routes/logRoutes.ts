import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { CustomerLog, parseObjectId } from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';
import {
  buildPrintSlipPayload,
  triggerPostCaptureAutomation,
} from '../services/receptionAutomationService.js';

const ackBodySchema = z
  .object({
    voiceAnnounced: z.boolean().optional(),
    printed: z.boolean().optional(),
  })
  .strict();

const simulateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(5).max(32),
    source: z.string().trim().max(64).optional(),
  })
  .strict();

function requireAuthOrDesktopKey(req: Request, res: Response, next: NextFunction) {
  const desktopKey = req.headers['x-reception-key'];
  if (typeof desktopKey === 'string' && desktopKey.length > 0) {
    if (!env.RECEPTION_DESKTOP_KEY || desktopKey === env.RECEPTION_DESKTOP_KEY) {
      return next();
    }
    return next(Errors.forbidden('Invalid reception desktop key'));
  }
  return requireAuth(req, res, next);
}

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));
    const logs = await CustomerLog.find({ businessId: bizObjId })
      .sort({ checkInTime: -1 })
      .limit(limit)
      .lean();

    res.json({
      logs: logs.map((l) => ({
        ...l,
        id: String(l._id),
      })),
    });
  }),
);

router.post(
  '/simulate',
  requireAuth,
  validate({ body: simulateBodySchema }),
  asyncHandler(async (req, res) => {
    const { name, phone, source } = req.body as z.infer<typeof simulateBodySchema>;
    const result = await triggerPostCaptureAutomation({
      businessId: req.auth!.businessId,
      name,
      phone,
      source: source || 'Manual Test Check-in',
    });
    res.status(201).json({ log: result.log.toJSON() });
  }),
);

router.post(
  '/:id/ack',
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema, body: ackBodySchema }),
  asyncHandler(async (req, res) => {
    const logId = parseObjectId(String(req.params.id), 'logId');
    const filter: Record<string, any> = { _id: logId };
    if (req.auth?.businessId) {
      filter.businessId = parseObjectId(req.auth.businessId, 'businessId');
    }

    const body = req.body as z.infer<typeof ackBodySchema>;
    const updates: Record<string, any> = {
      voiceAnnounced: body.voiceAnnounced ?? true,
      printed: body.printed ?? true,
      acknowledgedAt: new Date(),
    };

    const log = await CustomerLog.findOneAndUpdate(filter, { $set: updates }, { new: true });
    if (!log) throw Errors.notFound('Customer log not found');

    emitToBusiness(String(log.businessId), 'log:updated', log.toJSON());
    res.json({ log: log.toJSON() });
  }),
);

router.post(
  '/:id/reprint',
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const logId = parseObjectId(String(req.params.id), 'logId');
    const log = await CustomerLog.findOne({ _id: logId, businessId: bizObjId });
    if (!log) throw Errors.notFound('Customer log not found');

    emitToBusiness(req.auth!.businessId, 'guest:print-slip', buildPrintSlipPayload(log));
    res.json({ dispatched: true, logId: log.id });
  }),
);

router.post(
  '/:id/replay-voice',
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const logId = parseObjectId(String(req.params.id), 'logId');
    const log = await CustomerLog.findOne({ _id: logId, businessId: bizObjId });
    if (!log) throw Errors.notFound('Customer log not found');

    emitToBusiness(req.auth!.businessId, 'guest:welcome-voice', {
      id: log.id,
      businessId: req.auth!.businessId,
      name: log.name,
      phone: log.phone,
      source: log.source,
      checkInTime: log.checkInTime.toISOString(),
    });
    res.json({ dispatched: true, logId: log.id });
  }),
);

export default router;
