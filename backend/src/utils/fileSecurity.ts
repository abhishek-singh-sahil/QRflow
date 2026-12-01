import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Errors } from './errors.js';

export interface AllowedUploadRule {
  extensions: string[];
  mimeTypes: string[];
}

export const LOGO_UPLOAD_RULES: AllowedUploadRule = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp'],
  mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
};

export const ATTACHMENT_UPLOAD_RULES: AllowedUploadRule = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'],
  mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
};

export function verifyFileSignature(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  const normalized = ext.toLowerCase();

  if (normalized === '.png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (normalized === '.jpg' || normalized === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (normalized === '.webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  if (normalized === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }

  return false;
}

export async function saveVerifiedUpload(
  file: Express.Multer.File,
  subdir: 'logos' | 'attachments',
  rules: AllowedUploadRule,
): Promise<{
  storedName: string;
  relativePath: string;
  mimeType: string;
  size: number;
}> {
  const originalExt = path.extname(file.originalname || '').toLowerCase();
  if (!rules.extensions.includes(originalExt)) {
    throw Errors.badRequest(`Unsupported file extension: ${originalExt || 'none'}`);
  }

  if (!rules.mimeTypes.includes(file.mimetype)) {
    throw Errors.badRequest(`Unsupported MIME type: ${file.mimetype}`);
  }

  if (!verifyFileSignature(file.buffer, originalExt)) {
    throw Errors.badRequest('File content does not match its declared type');
  }

  const storedName = `${crypto.randomUUID()}${originalExt}`;
  const targetDir = path.resolve(env.UPLOAD_DIR, subdir);
  await fs.mkdir(targetDir, { recursive: true });

  const resolvedPath = path.resolve(targetDir, storedName);
  if (!resolvedPath.startsWith(targetDir + path.sep)) {
    throw Errors.badRequest('Invalid upload destination path');
  }

  await fs.writeFile(resolvedPath, file.buffer, { flag: 'wx' });

  return {
    storedName,
    relativePath: `${subdir}/${storedName}`,
    mimeType: file.mimetype,
    size: file.size,
  };
}

export function resolveSafeUploadPath(subdir: 'logos' | 'attachments', filename: string): string {
  if (!/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp|pdf)$/i.test(filename)) {
    throw Errors.badRequest('Invalid file identifier');
  }
  const baseDir = path.resolve(env.UPLOAD_DIR, subdir);
  const fullPath = path.resolve(baseDir, path.basename(filename));
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw Errors.forbidden('Access denied');
  }
  return fullPath;
}
