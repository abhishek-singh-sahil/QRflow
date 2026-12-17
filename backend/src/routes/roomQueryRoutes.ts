import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { AppModule } from '../types/enums.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { RoomQueryLog, parseObjectId } from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';
import { buildRoomQueryPrintSlipPayload } from '../services/receptionAutomationService.js';

const updateStatusSchema = z
  .object({
    status: z.enum(['NEW', 'IN_PROGRESS', 'COMPLETED']),
  })
  .strict();

function requireAuthOrDesktopKey(req: Request, res: Response, next: NextFunction) {
  const desktopKey = req.headers['x-reception-key'];
  if (typeof desktopKey === 'string' && desktopKey.length > 0) {
    const expectedKey = env.RECEPTION_DESKTOP_KEY || 'hotmag_reception_2026';
    if (desktopKey === expectedKey) {
      return next();
    }
    return next(Errors.forbidden('Invalid reception desktop key'));
  }
  return requireAuth(req, res, (err?: unknown) => {
    if (err) return next(err);
    return requireModule(AppModule.ROOM_QUERY)(req, res, next);
  });
}

function resolveBusinessId(req: Request): string {
  const candidate =
    req.auth?.businessId ||
    (typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '') ||
    (typeof req.headers['x-business-id'] === 'string' ? req.headers['x-business-id'].trim() : '');
  if (!candidate) {
    throw Errors.badRequest('businessId is required');
  }
  return candidate;
}

const router = Router();

router.get(
  '/',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const bizObjId = parseObjectId(businessId, 'businessId');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const filter: Record<string, any> = { businessId: bizObjId };
    if (status && ['NEW', 'IN_PROGRESS', 'COMPLETED'].includes(status)) {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { roomNumber: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { message: { $regex: search, $options: 'i' } },
      ];
    }

    const items = await RoomQueryLog.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    res.json({
      items: items.map((item) => ({
        ...item,
        id: String(item._id),
      })),
    });
  }),
);

router.patch(
  '/:id/status',
  requireAuth,
  validate({ params: idParamSchema, body: updateStatusSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const queryId = parseObjectId(String(req.params.id), 'id');
    const { status } = req.body as z.infer<typeof updateStatusSchema>;

    const updated = await RoomQueryLog.findOneAndUpdate(
      { _id: queryId, businessId: bizObjId },
      { $set: { status } },
      { new: true },
    );
    if (!updated) throw Errors.notFound('Room query not found');

    emitToBusiness(req.auth!.businessId, 'room:query-updated', updated.toJSON());
    res.json({ item: updated.toJSON() });
  }),
);

router.post(
  '/:id/replay-voice',
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const bizObjId = parseObjectId(businessId, 'businessId');
    const queryId = parseObjectId(String(req.params.id), 'id');

    const item = await RoomQueryLog.findOne({ _id: queryId, businessId: bizObjId });
    if (!item) throw Errors.notFound('Room query not found');

    emitToBusiness(businessId, 'room:query-voice', {
      id: item.id,
      businessId,
      roomNumber: item.roomNumber,
      guestName: item.guestName || 'Guest',
      category: item.category,
      message: item.message,
      createdAt: item.createdAt.toISOString(),
    });
    res.json({ dispatched: true, id: item.id });
  }),
);

router.post(
  '/:id/reprint',
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const bizObjId = parseObjectId(businessId, 'businessId');
    const queryId = parseObjectId(String(req.params.id), 'id');

    const item = await RoomQueryLog.findOne({ _id: queryId, businessId: bizObjId });
    if (!item) throw Errors.notFound('Room query not found');

    const printPayload = await buildRoomQueryPrintSlipPayload(item);
    emitToBusiness(businessId, 'room:query-print', {
      ...printPayload,
      reprint: true,
    });
    res.json({ dispatched: true, id: item.id });
  }),
);

router.post(
  '/:id/ack-print',
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const queryId = parseObjectId(String(req.params.id), 'id');
    const filter: Record<string, any> = { _id: queryId };
    if (req.auth?.businessId) {
      filter.businessId = parseObjectId(req.auth.businessId, 'businessId');
    }
    const item = await RoomQueryLog.findOneAndUpdate(
      filter,
      { $set: { printed: true } },
      { new: true },
    );
    if (!item) throw Errors.notFound('Room query not found');
    res.json({ item: item.toJSON() });
  }),
);

router.post(
  '/:id/ack',
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const queryId = parseObjectId(String(req.params.id), 'id');
    const filter: Record<string, any> = { _id: queryId };
    if (req.auth?.businessId) {
      filter.businessId = parseObjectId(req.auth.businessId, 'businessId');
    }
    const item = await RoomQueryLog.findOneAndUpdate(
      filter,
      { $set: { voiceAnnounced: true } },
      { new: true },
    );
    if (!item) throw Errors.notFound('Room query not found');
    res.json({ item: item.toJSON() });
  }),
);

export default router;
