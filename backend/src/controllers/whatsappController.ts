import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { LOGO_UPLOAD_RULES, saveVerifiedUpload } from '../utils/fileSecurity.js';
import { PublicMedia, parseObjectId } from '../models/index.js';
import * as whatsappService from '../services/whatsappService.js';

export async function getConfig(req: Request, res: Response) {
  const config = await whatsappService.getOrCreateWhatsAppConfig(req.auth!.businessId);
  res.json({ config });
}

export async function listDotPeTemplates(req: Request, res: Response) {
  const templates = await whatsappService.listDotPeApprovedTemplates(req.auth!.businessId);
  res.json({ templates });
}

export async function updateConfig(req: Request, res: Response) {
  const config = await whatsappService.updateWhatsAppConfig(
    req.auth!.businessId,
    req.auth!.userId,
    req.body,
  );
  res.json({ config });
}

export async function regenerateQr(req: Request, res: Response) {
  const config = await whatsappService.regenerateWhatsAppQr(
    req.auth!.businessId,
    req.auth!.userId,
  );
  res.json({ config });
}

export async function downloadQr(req: Request, res: Response) {
  const format = req.query.format === 'svg' ? 'svg' : 'png';
  const asset = await whatsappService.getWhatsAppQrAsset(req.auth!.businessId, format);
  res.setHeader('Content-Type', asset.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${asset.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(asset.data);
}

export async function getStats(req: Request, res: Response) {
  const stats = await whatsappService.getWhatsAppStats(req.auth!.businessId);
  res.json({ stats });
}

export async function listLeads(req: Request, res: Response) {
  const result = await whatsappService.listWhatsAppLeads(
    req.auth!.businessId,
    req.query as any,
  );
  res.json(result);
}

export async function retrySync(req: Request, res: Response) {
  const result = await whatsappService.retryWhatsAppLeadSync(
    req.auth!.businessId,
    String(req.params.id),
  );
  res.json(result);
}

export async function syncUnsynced(req: Request, res: Response) {
  const includeSynced = Boolean(req.body?.includeSynced);
  const result = await whatsappService.syncUnsyncedWhatsAppLeads(req.auth!.businessId, {
    includeSynced,
  });
  res.json(result);
}

export async function createSheet(req: Request, res: Response) {
  const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
  const result = await whatsappService.createWhatsAppSpreadsheet(
    req.auth!.businessId,
    req.auth!.userId,
    title,
  );
  res.status(201).json(result);
}

export async function uploadGreetingImage(req: Request, res: Response) {
  if (!req.file) {
    throw Errors.badRequest('Image file is required');
  }
  const saved = await saveVerifiedUpload(req.file, 'logos', LOGO_UPLOAD_RULES);
  await PublicMedia.create({
    businessId: parseObjectId(req.auth!.businessId, 'businessId'),
    filename: saved.storedName,
    mimeType: saved.mimeType,
    data: req.file.buffer,
  });
  const imageUrl = `${env.API_URL.replace(/\/$/, '')}/api/public/logos/${saved.storedName}`;
  await whatsappService.updateWhatsAppConfig(req.auth!.businessId, req.auth!.userId, {
    autoReplyImageUrl: imageUrl,
  });
  res.status(201).json({ imageUrl });
}

export async function getPublicWhatsApp(req: Request, res: Response) {
  const whatsapp = await whatsappService.getPublicWhatsAppRedirect(
    String(req.params.slug),
    typeof req.query.t === 'string' ? req.query.t : undefined,
  );
  res.setHeader('Cache-Control', 'no-store');
  res.json({ whatsapp });
}

export async function verifyWebhook(req: Request, res: Response) {
  const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
  const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
  const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
  const slug = typeof req.params.slug === 'string' ? req.params.slug : undefined;

  const ok = await whatsappService.verifyWebhookSubscription({ slug, mode, token });
  if (!ok) {
    throw Errors.forbidden('Invalid webhook verify token');
  }

  res.status(200).type('text/plain').send(challenge);
}

export async function receiveWebhook(req: Request, res: Response) {
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
  const signature = req.headers['x-hub-signature-256'];
  const sigStr = typeof signature === 'string' ? signature : undefined;
  const slug = typeof req.params.slug === 'string' ? req.params.slug : undefined;

  const payload = req.body ?? {};
  const { secret, scopedConfig } = await whatsappService.resolveWebhookSignatureSecret(
    slug,
    payload,
  );

  const isDotPePayload =
    scopedConfig?.provider === 'DOTPE' ||
    (payload?.object !== 'whatsapp_business_account' && !sigStr);

  if (!isDotPePayload && !whatsappService.verifyWhatsAppSignature(rawBody, sigStr, secret)) {
    throw Errors.forbidden('Invalid WhatsApp webhook signature');
  }

  const summary = await whatsappService.processWhatsAppWebhookPayload(payload, {
    scopedConfig,
  });
  res.status(200).json({ received: true, ...summary });
}
