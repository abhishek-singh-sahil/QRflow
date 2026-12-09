import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { ExternalApiLog, parseObjectId } from '../models/index.js';
import { sendDirectWhatsAppMessage } from '../services/whatsappService.js';

const ingestSchema = z
  .object({
    provider: z.string().trim().max(80).default('eSavenue'),
    guestName: z.string().trim().min(1).max(140),
    phone: z.string().trim().min(5).max(32),
    bookingRef: z.string().trim().min(1).max(120),
    amount: z.coerce.number().min(0).default(0),
    status: z.string().trim().max(64).default('CONFIRMED'),
    rawPayload: z.record(z.unknown()).optional(),
  })
  .strict();

const sendWhatsAppSchema = z
  .object({
    message: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

    const filter: Record<string, any> = { businessId: bizObjId };
    if (search) {
      filter.$or = [
        { guestName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { bookingRef: { $regex: search, $options: 'i' } },
        { provider: { $regex: search, $options: 'i' } },
      ];
    }
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) filter.createdAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
    }

    const logs = await ExternalApiLog.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    res.json({
      items: logs.map((l) => ({
        ...l,
        id: String(l._id),
      })),
    });
  }),
);

router.post(
  '/ingest',
  validate({ body: ingestSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const body = req.body as z.infer<typeof ingestSchema>;
    const doc = await ExternalApiLog.create({
      businessId: bizObjId,
      provider: body.provider,
      guestName: body.guestName,
      phone: body.phone,
      bookingRef: body.bookingRef,
      amount: body.amount,
      status: body.status,
      rawPayload: body.rawPayload ?? body,
      whatsappSent: false,
    });
    res.status(201).json({ item: doc.toJSON() });
  }),
);

router.post(
  '/sync',
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const endpoint =
      (typeof req.body?.apiUrl === 'string' && req.body.apiUrl.trim()) || env.ESAVENUE_API_URL;

    if (!endpoint) {
      throw Errors.badRequest(
        'No external eSavenue/Resavenue API URL configured. Set ESAVENUE_API_URL or provide apiUrl.',
      );
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (env.ESAVENUE_API_KEY) {
      headers.Authorization = `Bearer ${env.ESAVENUE_API_KEY}`;
    }
    const apiRes = await fetch(endpoint, { headers });
    if (!apiRes.ok) {
      throw Errors.badRequest(`External API returned HTTP ${apiRes.status}`);
    }
    const raw = (await apiRes.json()) as any;
    const rows: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];

    let imported = 0;
    for (const r of rows.slice(0, 100)) {
      const bookingRef = String(r.bookingRef || r.booking_id || r.id || '').trim();
      const guestName = String(r.guestName || r.guest_name || r.name || 'Guest').trim();
      const phone = String(r.phone || r.mobile || '').trim();
      if (!bookingRef || !phone) continue;

      const exists = await ExternalApiLog.findOne({ businessId: bizObjId, bookingRef }).select('_id');
      if (exists) continue;

      await ExternalApiLog.create({
        businessId: bizObjId,
        provider: String(r.provider || 'eSavenue'),
        guestName,
        phone,
        bookingRef,
        amount: Number(r.amount || r.total || 0),
        status: String(r.status || 'CONFIRMED'),
        rawPayload: r,
        whatsappSent: false,
      });
      imported++;
    }

    res.json({ imported, totalFetched: rows.length });
  }),
);

router.post(
  '/:id/send-whatsapp',
  validate({ params: idParamSchema, body: sendWhatsAppSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const logId = parseObjectId(String(req.params.id), 'externalLogId');

    const item = await ExternalApiLog.findOne({ _id: logId, businessId: bizObjId });
    if (!item) throw Errors.notFound('External API record not found');

    const body = req.body as z.infer<typeof sendWhatsAppSchema>;
    const text =
      body.message ||
      `Hello ${item.guestName}, your booking (${item.bookingRef}) at Motel Divine is ${item.status}. Amount: ₹${item.amount}. We look forward to welcoming you!`;

    const result = await sendDirectWhatsAppMessage({
      businessId: req.auth!.businessId,
      toPhone: item.phone,
      messageText: text,
    });

    if (!result.sent) {
      item.whatsappError = result.error || 'Failed to send WhatsApp message';
      await item.save();
      throw Errors.badRequest(item.whatsappError);
    }

    item.whatsappSent = true;
    item.whatsappSentAt = new Date();
    item.whatsappError = null;
    await item.save();

    res.json({ item: item.toJSON(), messageId: result.messageId });
  }),
);

export default router;
