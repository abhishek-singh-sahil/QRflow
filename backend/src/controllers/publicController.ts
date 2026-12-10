import fs from 'node:fs/promises';
import type { Request, Response } from 'express';
import { Errors } from '../utils/errors.js';
import { resolveSafeUploadPath } from '../utils/fileSecurity.js';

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
