import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import * as whatsappService from '../services/whatsappService.js';

export async function getConfig(req: Request, res: Response) {
  const config = await whatsappService.getOrCreateWhatsAppConfig(req.auth!.businessId);
  res.json({ config });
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

export async function getPublicWhatsApp(req: Request, res: Response) {
  const whatsapp = await whatsappService.getPublicWhatsAppRedirect(
    String(req.params.slug),
    typeof req.query.t === 'string' ? req.query.t : undefined,
  );
  res.setHeader('Cache-Control', 'no-store');
  res.json({ whatsapp });
}

export async function verifyWebhook(req: Request, res: Response) {
  const mode = req.query['hub.mode'];
  const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
  const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

  if (!env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || mode !== 'subscribe' || !token) {
    throw Errors.forbidden('Webhook verification failed');
  }

  const a = Buffer.from(token);
  const b = Buffer.from(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw Errors.forbidden('Invalid webhook verify token');
  }

  res.status(200).type('text/plain').send(challenge);
}

export async function receiveWebhook(req: Request, res: Response) {
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
  const signature = req.headers['x-hub-signature-256'];
  const sigStr = typeof signature === 'string' ? signature : undefined;

  if (!whatsappService.verifyWhatsAppSignature(rawBody, sigStr)) {
    throw Errors.forbidden('Invalid WhatsApp webhook signature');
  }

  const summary = await whatsappService.processWhatsAppWebhookPayload(req.body ?? {});
  res.status(200).json({ received: true, ...summary });
}
