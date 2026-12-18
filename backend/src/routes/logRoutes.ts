import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Router, type Request, type Response, type NextFunction } from 'express';

const require = createRequire(import.meta.url);
const archiver = require('archiver') as (
  format: 'zip',
  options?: { zlib?: { level: number } },
) => {
  on: (event: string, cb: (err: unknown) => void) => void;
  pipe: (dest: unknown) => void;
  file: (filePath: string, data: { name: string }) => void;
  append: (source: string, data: { name: string }) => void;
  finalize: () => Promise<void>;
};
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppModule } from '../types/enums.js';
import { requireAuth, requireModule } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';
import { idParamSchema } from '../validators/formValidators.js';
import { BusinessLocation, CustomerLog, ExternalApiLog, parseObjectId } from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';
import {
  buildLivePrintSlipPayload,
  resolveActiveOfferForToday,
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
    const expectedKey = env.RECEPTION_DESKTOP_KEY || 'hotmag_reception_2026';
    if (desktopKey === expectedKey) {
      return next();
    }
    return next(Errors.forbidden('Invalid reception desktop key'));
  }
  return requireAuth(req, res, next);
}

const router = Router();

router.get(
  '/download-agent',
  requireAuth,
  requireModule(AppModule.WHATSAPP),
  asyncHandler(async (req, res) => {
    if (env.RECEPTION_EXE_URL) {
      if (req.query.resolve === '1') {
        return res.json({ type: 'redirect', url: env.RECEPTION_EXE_URL });
      }
      return res.redirect(302, env.RECEPTION_EXE_URL);
    }

    const exePath = path.resolve(
      process.cwd(),
      '../desktop-reception-agent/dist/HotMag-Reception.exe',
    );
    if (fs.existsSync(exePath)) {
      return res.download(exePath, 'HotMag-Reception.exe');
    }

    const agentDir = path.resolve(process.cwd(), '../desktop-reception-agent');
    if (!fs.existsSync(agentDir)) {
      throw Errors.notFound('Desktop Reception Agent package not found on server');
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="motel-divine-reception-agent.zip"',
    );

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err: unknown) => {
      throw err;
    });
    archive.pipe(res);

    const filesToInclude = [
      'package.json',
      'main.js',
      'preload.js',
      'index.html',
      'renderer.js',
      '.env.example',
      'README.md',
    ];

    for (const fname of filesToInclude) {
      const fullPath = path.join(agentDir, fname);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: `motel-divine-reception-agent/${fname}` });
      }
    }

    const prefilledEnv = [
      `BACKEND_URL=${env.API_URL}`,
      `BUSINESS_ID=${req.auth!.businessId}`,
      `RECEPTION_DESKTOP_KEY=${env.RECEPTION_DESKTOP_KEY || ''}`,
      'PRINTER_TYPE=epson',
      'PRINTER_INTERFACE=//localhost/POS-80',
      'CHARACTER_SET=SLOVENIA',
      '',
    ].join('\n');
    archive.append(prefilledEnv, { name: 'motel-divine-reception-agent/.env' });

    const installBat = [
      '@echo off',
      'cd /d "%~dp0"',
      'if not exist "node_modules" (',
      '  echo Installing Motel Divine Reception Companion dependencies...',
      '  call npm install',
      ')',
      'echo Starting Motel Divine Reception Companion...',
      'call npm start',
      '',
    ].join('\r\n');
    archive.append(installBat, { name: 'motel-divine-reception-agent/install-and-run.bat' });

    await archive.finalize();
  }),
);

function resolveBusinessId(req: Request): string {
  const candidate =
    req.auth?.businessId ||
    (typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '') ||
    (typeof req.headers['x-business-id'] === 'string' ? req.headers['x-business-id'].trim() : '');
  if (!candidate) throw Errors.badRequest('businessId is required');
  return candidate;
}

router.get(
  '/active-offer',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const offer = await resolveActiveOfferForToday(businessId);
    res.json({ offer: offer ? offer.toJSON() : null });
  }),
);

router.get(
  '/',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const bizObjId = parseObjectId(businessId, 'businessId');
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));
    const [logs, activeRooms, activeBookings] = await Promise.all([
      CustomerLog.find({ businessId: bizObjId })
        .select('-paymentQrDataUrl')
        .sort({ lastMessageAt: -1, checkInTime: -1 })
        .limit(limit)
        .lean(),
      BusinessLocation.find({ businessId: bizObjId, activeBookingId: { $ne: null } })
        .select('assignedGuestPhone')
        .lean(),
      ExternalApiLog.find({
        businessId: bizObjId,
        status: { $ne: 'CHECKED_OUT' },
        assignedRoomId: { $ne: null },
      })
        .select('phone')
        .lean(),
    ]);

    const activePhoneLast10 = new Set<string>();
    for (const r of activeRooms) {
      const p = String(r.assignedGuestPhone || '').replace(/\D/g, '').slice(-10);
      if (p.length >= 6) activePhoneLast10.add(p);
    }
    for (const b of activeBookings) {
      const p = String(b.phone || '').replace(/\D/g, '').slice(-10);
      if (p.length >= 6) activePhoneLast10.add(p);
    }

    res.json({
      logs: logs.map((l) => {
        const last10 = String(l.phone || '').replace(/\D/g, '').slice(-10);
        return {
          ...l,
          id: String(l._id),
          hasActiveBooking: last10.length >= 6 && activePhoneLast10.has(last10),
        };
      }),
    });
  }),
);

router.post(
  '/:id/mark-read',
  requireAuth,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');
    const logId = parseObjectId(String(req.params.id), 'id');
    const updated = await CustomerLog.findOneAndUpdate(
      { _id: logId, businessId: bizObjId },
      { $set: { hasUnreadMessage: false } },
      { new: true },
    );
    if (!updated) throw Errors.notFound('Log not found');
    const payload = updated.toJSON();
    emitToBusiness(req.auth!.businessId, 'log:updated', payload);
    res.json({ item: payload });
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
  requireAuthOrDesktopKey,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const businessId = resolveBusinessId(req);
    const bizObjId = parseObjectId(businessId, 'businessId');
    const logId = parseObjectId(String(req.params.id), 'logId');
    const log = await CustomerLog.findOne({ _id: logId, businessId: bizObjId });
    if (!log) throw Errors.notFound('Customer log not found');

    const slipPayload = await buildLivePrintSlipPayload(log);
    emitToBusiness(businessId, 'guest:print-slip', slipPayload);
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
