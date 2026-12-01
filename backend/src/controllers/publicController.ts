import fs from 'node:fs/promises';
import type { Request, Response } from 'express';
import { Errors } from '../utils/errors.js';
import {
  ATTACHMENT_UPLOAD_RULES,
  resolveSafeUploadPath,
  saveVerifiedUpload,
} from '../utils/fileSecurity.js';
import * as submissionService from '../services/submissionService.js';

export async function getPublicForm(req: Request, res: Response) {
  const form = await submissionService.getPublicForm(String(req.params.publicId), {
    qrToken: typeof req.query.qr === 'string' ? req.query.qr : undefined,
    locationCode: typeof req.query.loc === 'string' ? req.query.loc : undefined,
  });

  res.setHeader('Cache-Control', 'no-store');
  res.json({ form });
}

export async function submitPublicForm(req: Request, res: Response) {
  const headerIdempotency = req.headers['x-idempotency-key'];
  const idempotencyKey =
    typeof headerIdempotency === 'string' && headerIdempotency.length >= 8
      ? headerIdempotency
      : req.body.idempotencyKey;

  const result = await submissionService.submitPublicForm(String(req.params.publicId), {
    ...req.body,
    idempotencyKey,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.status(result.duplicate ? 200 : 201).json(result);
}

export async function uploadPublicAttachment(req: Request, res: Response) {
  if (!req.file) {
    throw Errors.badRequest('File is required');
  }
  const saved = await saveVerifiedUpload(req.file, 'attachments', ATTACHMENT_UPLOAD_RULES);
  res.status(201).json({
    attachment: {
      storedName: saved.storedName,
      originalName: req.file.originalname.slice(0, 120),
      mimeType: saved.mimeType,
      size: saved.size,
    },
  });
}

export async function servePublicLogo(req: Request, res: Response) {
  const filename = String(req.params.filename);
  const fullPath = resolveSafeUploadPath('logos', filename);
  const data = await fs.readFile(fullPath).catch(() => {
    throw Errors.notFound('Logo not found');
  });

  const ext = filename.split('.').pop()?.toLowerCase();
  const mime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(data);
}
