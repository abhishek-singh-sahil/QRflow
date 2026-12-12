import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { AppModule } from '../types/enums.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { FoodOrderLog, parseObjectId } from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';

const ingestFoodOrderSchema = z
  .object({
    platform: z.string().trim().max(64).default('Mid-Manager'),
    orderId: z.string().trim().min(1).max(120),
    customerName: z.string().trim().max(120).default('Guest'),
    phone: z.string().trim().max(32).default(''),
    itemsSummary: z.string().trim().max(1000).default(''),
    items: z.array(z.unknown()).optional(),
    totalAmount: z.coerce.number().min(0).default(0),
    status: z.string().trim().max(48).default('NEW'),
    rawPayload: z.record(z.unknown()).optional(),
  })
  .strict();

const updateFoodStatusSchema = z
  .object({
    status: z.string().trim().min(1).max(48),
  })
  .strict();

const router = Router();
router.use(requireAuth, requireModule(AppModule.FOOD_ORDER));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const filter: Record<string, any> = { businessId: bizObjId };
    if (search) {
      filter.$or = [
        { orderId: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { platform: { $regex: search, $options: 'i' } },
        { itemsSummary: { $regex: search, $options: 'i' } },
      ];
    }

    const items = await FoodOrderLog.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    res.json({
      items: items.map((item) => ({
        ...item,
        id: String(item._id),
      })),
    });
  }),
);

router.post(
  '/ingest',
  validate({ body: ingestFoodOrderSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const body = req.body as z.infer<typeof ingestFoodOrderSchema>;

    const doc = await FoodOrderLog.findOneAndUpdate(
      { businessId: bizObjId, orderId: body.orderId },
      {
        $set: {
          platform: body.platform,
          customerName: body.customerName,
          phone: body.phone,
          itemsSummary: body.itemsSummary,
          items: body.items ?? [],
          totalAmount: body.totalAmount,
          status: body.status,
          rawPayload: body.rawPayload ?? body,
        },
      },
      { upsert: true, new: true },
    );

    emitToBusiness(req.auth!.businessId, 'food:order-created', doc.toJSON());
    res.status(201).json({ item: doc.toJSON() });
  }),
);

router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: updateFoodStatusSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const orderId = parseObjectId(String(req.params.id), 'id');
    const { status } = req.body as z.infer<typeof updateFoodStatusSchema>;

    const updated = await FoodOrderLog.findOneAndUpdate(
      { _id: orderId, businessId: bizObjId },
      { $set: { status } },
      { new: true },
    );
    if (!updated) throw Errors.notFound('Food order not found');

    emitToBusiness(req.auth!.businessId, 'food:order-updated', updated.toJSON());
    res.json({ item: updated.toJSON() });
  }),
);

export default router;
