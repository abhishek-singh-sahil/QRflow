import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { AppModule } from '../types/enums.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { DailyOffer, parseObjectId } from '../models/index.js';
import { DAYS_OF_WEEK } from '../models/DailyOffer.js';

const upsertOfferSchema = z
  .object({
    dayOfWeek: z.enum(DAYS_OF_WEEK),
    offerTitle: z.string().trim().min(2).max(160),
    discountText: z.string().trim().min(2).max(240),
    couponPrefix: z.string().trim().min(2).max(24).default('DIVINE'),
    termsAndConditions: z.string().trim().max(1000).default('Valid on dine-in / stay during active hours.'),
    validHours: z.string().trim().max(120).default('24 Hours'),
    printDelayMinutes: z.coerce.number().int().min(0).max(1440).default(0),
    landingPageUrl: z.string().trim().url().max(500).default('https://qrformflow.vercel.app'),
    paymentQrDataUrl: z.string().max(450000).nullable().optional(),
    hotelLogoDataUrl: z.string().max(250000).nullable().optional(),
    importantContacts: z.string().trim().max(1000).optional().default(''),
    menuHighlights: z.string().trim().max(2500).optional().default(''),
    isActive: z.boolean().default(true),
  })
  .strict();

const router = Router();
router.use(requireAuth, requireModule(AppModule.WHATSAPP));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const offers = await DailyOffer.find({ businessId: bizObjId }).lean();
    res.json({
      offers: offers.map((o) => ({
        ...o,
        id: String(o._id),
      })),
    });
  }),
);

router.post(
  '/',
  validate({ body: upsertOfferSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const body = req.body as z.infer<typeof upsertOfferSchema>;

    const offer = await DailyOffer.findOneAndUpdate(
      { businessId: bizObjId, dayOfWeek: body.dayOfWeek },
      {
        $set: {
          ...body,
          couponPrefix: body.couponPrefix.toUpperCase(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    res.status(201).json({ offer: offer.toJSON() });
  }),
);

router.put(
  '/:id',
  validate({ params: idParamSchema, body: upsertOfferSchema.partial() }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const offerId = parseObjectId(String(req.params.id), 'offerId');

    const offer = await DailyOffer.findOneAndUpdate(
      { _id: offerId, businessId: bizObjId },
      { $set: req.body },
      { new: true },
    );
    if (!offer) throw Errors.notFound('Offer not found');
    res.json({ offer: offer.toJSON() });
  }),
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const offerId = parseObjectId(String(req.params.id), 'offerId');
    const deleted = await DailyOffer.findOneAndDelete({ _id: offerId, businessId: bizObjId });
    if (!deleted) throw Errors.notFound('Offer not found');
    res.json({ deleted: true });
  }),
);

export default router;
