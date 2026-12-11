import fs from 'node:fs/promises';
import type { Request, Response } from 'express';
import { Errors } from '../utils/errors.js';
import { resolveSafeUploadPath } from '../utils/fileSecurity.js';
import { PublicMedia } from '../models/index.js';

export async function servePublicLogo(req: Request, res: Response) {
  const filename = String(req.params.filename);

  const media = await PublicMedia.findOne({ filename }).lean();
  if (media?.data) {
    res.setHeader('Content-Type', media.mimeType || 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(Buffer.isBuffer(media.data) ? media.data : Buffer.from((media.data as any).buffer || media.data));
  }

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
