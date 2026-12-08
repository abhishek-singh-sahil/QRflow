import type { Request, Response } from 'express';
import * as paymentService from '../services/paymentService.js';

export async function getConfig(req: Request, res: Response) {
  const config = await paymentService.getOrCreatePaymentConfig(req.auth!.businessId);
  res.json({ config });
}

export async function updateConfig(req: Request, res: Response) {
  const config = await paymentService.updatePaymentConfig(
    req.auth!.businessId,
    req.auth!.userId,
    req.body,
  );
  res.json({ config });
}

export async function regenerateQr(req: Request, res: Response) {
  const config = await paymentService.regeneratePaymentQr(
    req.auth!.businessId,
    req.auth!.userId,
  );
  res.json({ config });
}

export async function downloadQr(req: Request, res: Response) {
  const format = req.query.format === 'svg' ? 'svg' : 'png';
  const asset = await paymentService.getPaymentQrAsset(req.auth!.businessId, format);
  res.setHeader('Content-Type', asset.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${asset.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(asset.data);
}

export async function getStats(req: Request, res: Response) {
  const stats = await paymentService.getPaymentStats(req.auth!.businessId);
  res.json({ stats });
}

export async function listSubmissions(req: Request, res: Response) {
  const result = await paymentService.listPaymentSubmissions(
    req.auth!.businessId,
    req.query as any,
  );
  res.json(result);
}

export async function updateStatus(req: Request, res: Response) {
  const result = await paymentService.updatePaymentSubmissionStatus(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
    req.body.paymentStatus,
  );
  res.json(result);
}

export async function retrySync(req: Request, res: Response) {
  const result = await paymentService.retryPaymentSync(
    req.auth!.businessId,
    String(req.params.id),
  );
  res.json(result);
}

export async function syncUnsynced(req: Request, res: Response) {
  const includeSynced = Boolean(req.body?.includeSynced);
  const result = await paymentService.syncUnsyncedPaymentSubmissions(req.auth!.businessId, {
    includeSynced,
  });
  res.json(result);
}

export async function createSheet(req: Request, res: Response) {
  const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
  const result = await paymentService.createPaymentSpreadsheet(
    req.auth!.businessId,
    req.auth!.userId,
    title,
  );
  res.status(201).json(result);
}

export async function getPublicPayment(req: Request, res: Response) {
  const payment = await paymentService.getPublicPaymentPage(
    String(req.params.slug),
    typeof req.query.t === 'string' ? req.query.t : undefined,
  );
  res.setHeader('Cache-Control', 'no-store');
  res.json({ payment });
}

export async function submitPublicPayment(req: Request, res: Response) {
  const headerIdem = req.headers['x-idempotency-key'];
  const idempotencyKey =
    typeof headerIdem === 'string' && headerIdem.length >= 8
      ? headerIdem
      : req.body.idempotencyKey;

  const result = await paymentService.submitPublicPayment(String(req.params.slug), {
    ...req.body,
    idempotencyKey,
    ipAddress: req.ip,
  });
  res.status(result.duplicate ? 200 : 201).json(result);
}

export async function receivePineLabsWebhook(req: Request, res: Response) {
  const result = await paymentService.handlePineLabsWebhook(
    String(req.params.slug),
    req.body ?? {},
  );
  res.status(200).json({ received: true, ...result });
}
