import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { AppModule } from '../types/enums.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import {
  BusinessLocation,
  CustomerLog,
  ExternalApiLog,
  ResAvenueConfig,
  parseObjectId,
} from '../models/index.js';
import { sendDirectWhatsAppMessage } from '../services/whatsappService.js';
import { getOrCreateResAvenueConfig } from '../services/resavenueService.js';
import { createNewSpreadsheet } from '../integrations/googleSheets.js';
import { emitToBusiness } from '../realtime/socketServer.js';

const ingestSchema = z
  .object({
    provider: z.string().trim().max(80).default('eSavenue'),
    guestName: z.string().trim().min(1).max(140),
    phone: z.string().trim().min(5).max(32),
    bookingRef: z.string().trim().min(1).max(120),
    amount: z.coerce.number().min(0).default(0),
    status: z.string().trim().max(64).default('CONFIRMED'),
    bookingDate: z.string().trim().max(64).optional(),
    checkIn: z.string().trim().max(40).optional(),
    checkOut: z.string().trim().max(40).optional(),
    roomType: z.string().trim().max(120).optional(),
    sourceCustomerLogId: z.string().trim().max(64).optional(),
    rawPayload: z.record(z.unknown()).optional(),
  })
  .strict();

const sendWhatsAppSchema = z
  .object({
    message: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

const router = Router();
router.use(requireAuth, requireModule(AppModule.BOOKING));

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
  requireModule(AppModule.BOOKING_MANUAL),
  validate({ body: ingestSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const body = req.body as z.infer<typeof ingestSchema>;
    const last10 = body.phone.replace(/\D/g, '').slice(-10);
    const phoneRegex = last10.length >= 6 ? new RegExp(`${last10}$`) : null;

    if (phoneRegex) {
      const existingActive =
        (await BusinessLocation.findOne({
          businessId: bizObjId,
          activeBookingId: { $ne: null },
          assignedGuestPhone: phoneRegex,
        })
          .select('_id name')
          .lean()) ||
        (await ExternalApiLog.findOne({
          businessId: bizObjId,
          phone: phoneRegex,
          status: { $ne: 'CHECKED_OUT' },
          assignedRoomId: { $ne: null },
        })
          .select('_id assignedRoomName')
          .lean());

      if (existingActive) {
        throw Errors.badRequest(
          'This guest already has an active room booking. Check out the current room first.',
        );
      }
    }

    let sourceLog: any = null;
    if (body.sourceCustomerLogId) {
      const sourceLogObjId = parseObjectId(body.sourceCustomerLogId, 'sourceCustomerLogId');
      sourceLog = await CustomerLog.findOne({ _id: sourceLogObjId, businessId: bizObjId });
      if (!sourceLog) throw Errors.notFound('WhatsApp log not found');
      if (sourceLog.bookingId) {
        throw Errors.badRequest('A room booking was already created from this WhatsApp log.');
      }
    }

    const doc = await ExternalApiLog.create({
      businessId: bizObjId,
      provider: body.provider,
      guestName: body.guestName,
      phone: body.phone,
      bookingRef: body.bookingRef,
      amount: body.amount,
      status: body.status,
      bookingDate: body.bookingDate || new Date().toISOString(),
      checkIn: body.checkIn || null,
      checkOut: body.checkOut || null,
      roomType: body.roomType || null,
      rawPayload: body.rawPayload ?? body,
      whatsappSent: false,
    });

    if (sourceLog) {
      sourceLog.bookingId = doc._id;
      sourceLog.bookingCheckedOut = false;
      await sourceLog.save();
      emitToBusiness(req.auth!.businessId, 'log:updated', sourceLog.toJSON());
    }

    const payload = doc.toJSON();
    emitToBusiness(req.auth!.businessId, 'resavenue:booking-created', payload);
    res.status(201).json({ item: payload });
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

      const createdDoc = await ExternalApiLog.create({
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
      emitToBusiness(req.auth!.businessId, 'resavenue:booking-created', createdDoc.toJSON());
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

const updateResAvenueConfigSchema = z
  .object({
    hotelCode: z.string().trim().max(40).optional(),
    username: z.string().trim().max(140).optional(),
    password: z.string().trim().max(140).optional(),
    forwardUrl: z.string().trim().max(500).nullable().optional(),
    spreadsheetId: z.string().trim().max(160).nullable().optional(),
    spreadsheetTitle: z.string().trim().max(200).nullable().optional(),
    spreadsheetUrl: z.string().trim().max(500).nullable().optional(),
    sheetName: z.string().trim().max(80).optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

function extractSheetId(input: string): string {
  const m = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m?.[1] ?? input.trim();
}

router.get(
  '/resavenue/config',
  requireModule(AppModule.BOOKING_RESAVENUE),
  asyncHandler(async (req, res) => {
    const config = await getOrCreateResAvenueConfig(req.auth!.businessId);
    const webhookUrl = `${env.API_URL.replace(/\/$/, '')}/api/webhooks/resavenue/${req.auth!.businessId}`;
    res.json({ config: config.toJSON(), webhookUrl });
  }),
);

router.put(
  '/resavenue/config',
  requireModule(AppModule.BOOKING_RESAVENUE),
  validate({ body: updateResAvenueConfigSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const body = req.body as z.infer<typeof updateResAvenueConfigSchema>;
    await getOrCreateResAvenueConfig(req.auth!.businessId);

    const updates: Record<string, any> = {};
    if (body.hotelCode !== undefined) updates.hotelCode = body.hotelCode;
    if (body.username !== undefined) updates.username = body.username;
    if (body.password !== undefined) updates.password = body.password;
    if (body.forwardUrl !== undefined) updates.forwardUrl = body.forwardUrl || null;
    if (body.spreadsheetId !== undefined) {
      updates.spreadsheetId = body.spreadsheetId ? extractSheetId(body.spreadsheetId) : null;
      updates.headerSynced = false;
    }
    if (body.spreadsheetTitle !== undefined) updates.spreadsheetTitle = body.spreadsheetTitle;
    if (body.spreadsheetUrl !== undefined) updates.spreadsheetUrl = body.spreadsheetUrl;
    if (body.sheetName !== undefined) {
      updates.sheetName = body.sheetName || 'ResAvenue Bookings';
      updates.headerSynced = false;
    }
    if (body.enabled !== undefined) updates.enabled = body.enabled;

    const updated = await ResAvenueConfig.findOneAndUpdate(
      { businessId: bizObjId },
      { $set: updates },
      { new: true },
    );
    const webhookUrl = `${env.API_URL.replace(/\/$/, '')}/api/webhooks/resavenue/${req.auth!.businessId}`;
    res.json({ config: updated!.toJSON(), webhookUrl });
  }),
);

router.post(
  '/resavenue/create-sheet',
  requireModule(AppModule.BOOKING_RESAVENUE),
  asyncHandler(async (req, res) => {
    const bizId = req.auth!.businessId;
    const bizObjId = parseObjectId(bizId, 'businessId');
    await getOrCreateResAvenueConfig(bizId);

    const created = await createNewSpreadsheet(
      bizId,
      'HotMag — ResAvenue Bookings',
      'ResAvenue Bookings',
    );

    const updated = await ResAvenueConfig.findOneAndUpdate(
      { businessId: bizObjId },
      {
        $set: {
          spreadsheetId: created.spreadsheetId,
          spreadsheetTitle: created.title,
          spreadsheetUrl: created.url,
          sheetName: created.sheetName,
          headerSynced: false,
        },
      },
      { new: true },
    );

    res.status(201).json({ config: updated!.toJSON(), spreadsheet: created });
  }),
);

const assignRoomSchema = z
  .object({
    locationId: z.string().trim().min(12).max(64),
  })
  .strict();

function parseCheckOutExpiry(checkOut?: string | null): Date {
  if (checkOut) {
    const cleaned = checkOut.trim();
    // If YYYY-MM-DD, keep active until end of checkout day (23:59:59 IST)
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(cleaned)
      ? `${cleaned}T23:59:59+05:30`
      : cleaned;
    const d = new Date(dateOnly);
    if (!Number.isNaN(d.getTime()) && d.getTime() > Date.now()) {
      return d;
    }
  }
  return new Date(Date.now() + 48 * 60 * 60 * 1000);
}

router.post(
  '/:id/assign-room',
  validate({ params: idParamSchema, body: assignRoomSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const bookingId = parseObjectId(String(req.params.id), 'externalLogId');
    const { locationId } = req.body as z.infer<typeof assignRoomSchema>;
    const locObjId = parseObjectId(locationId, 'locationId');

    const [booking, room] = await Promise.all([
      ExternalApiLog.findOne({ _id: bookingId, businessId: bizObjId }),
      BusinessLocation.findOne({ _id: locObjId, businessId: bizObjId, archivedAt: null }),
    ]);

    if (!booking) throw Errors.notFound('Booking not found');
    if (!room) throw Errors.notFound('Room not found');
    if (booking.status === 'CHECKED_OUT') {
      throw Errors.conflict(
        'This guest has already checked out. Create a new booking to check in again.',
      );
    }
    if (room.activeBookingId && String(room.activeBookingId) !== String(booking._id)) {
      throw Errors.conflict(
        `${room.name} is already occupied by ${room.assignedGuestName || 'another guest'}. Check out that room first.`,
      );
    }

    // Clear any previous room assigned to this booking
    if (booking.assignedRoomId && String(booking.assignedRoomId) !== String(room._id)) {
      await BusinessLocation.updateOne(
        { _id: booking.assignedRoomId, activeBookingId: booking._id },
        {
          $set: {
            activeBookingId: null,
            assignedGuestName: null,
            assignedGuestPhone: null,
            assignedCheckInAt: null,
            assignedCheckOutAt: null,
          },
        },
      );
    }

    const checkOutAt = parseCheckOutExpiry(booking.checkOut);
    room.activeBookingId = booking._id;
    room.assignedGuestName = booking.guestName;
    room.assignedGuestPhone = booking.phone;
    room.assignedCheckInAt = new Date();
    room.assignedCheckOutAt = checkOutAt;
    await room.save();

    booking.assignedRoomId = room._id;
    booking.assignedRoomName = room.name;
    await booking.save();

    const linkedLog = await CustomerLog.findOneAndUpdate(
      { businessId: bizObjId, bookingId: booking._id },
      { $set: { bookedRoomName: room.name, bookingCheckedOut: false } },
      { new: true },
    );
    if (linkedLog) {
      emitToBusiness(req.auth!.businessId, 'log:updated', linkedLog.toJSON());
    }

    const itemJson = booking.toJSON();
    emitToBusiness(req.auth!.businessId, 'resavenue:booking-updated', itemJson);
    res.json({ item: itemJson, room: room.toJSON() });
  }),
);

router.post(
  '/:id/release-room',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const bookingId = parseObjectId(String(req.params.id), 'externalLogId');

    const booking = await ExternalApiLog.findOne({ _id: bookingId, businessId: bizObjId });
    if (!booking) throw Errors.notFound('Booking not found');

    await BusinessLocation.updateMany(
      { businessId: bizObjId, activeBookingId: booking._id },
      {
        $set: {
          activeBookingId: null,
          assignedGuestName: null,
          assignedGuestPhone: null,
          assignedCheckInAt: null,
          assignedCheckOutAt: null,
        },
      },
    );

    booking.status = 'CHECKED_OUT';
    booking.assignedRoomId = null;
    await booking.save();

    const linkedLog = await CustomerLog.findOneAndUpdate(
      { businessId: bizObjId, bookingId: booking._id },
      { $set: { bookingCheckedOut: true } },
      { new: true },
    );
    if (linkedLog) {
      emitToBusiness(req.auth!.businessId, 'log:updated', linkedLog.toJSON());
    }

    const itemJson = booking.toJSON();
    emitToBusiness(req.auth!.businessId, 'resavenue:booking-updated', itemJson);
    res.json({ item: itemJson });
  }),
);

export default router;
