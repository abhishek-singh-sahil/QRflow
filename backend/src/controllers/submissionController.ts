import fs from 'node:fs/promises';
import type { Request, Response } from 'express';
import { Errors } from '../utils/errors.js';
import { resolveSafeUploadPath } from '../utils/fileSecurity.js';
import * as submissionService from '../services/submissionService.js';

export async function listSubmissions(req: Request, res: Response) {
  const result = await submissionService.listSubmissions(req.auth!.businessId, req.query as any);
  res.json(result);
}

export async function getSubmission(req: Request, res: Response) {
  const submission = await submissionService.getSubmissionById(
    req.auth!.businessId,
    String(req.params.id),
  );
  res.json({ submission });
}

export async function archiveSubmission(req: Request, res: Response) {
  const submission = await submissionService.archiveSubmission(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
  );
  res.json({ submission });
}

export async function retrySync(req: Request, res: Response) {
  const result = await submissionService.retrySubmissionSync(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
  );
  res.json(result);
}

export async function exportCsv(req: Request, res: Response) {
  const formId = typeof req.query.formId === 'string' ? req.query.formId : undefined;
  const csv = await submissionService.exportSubmissionsCsv(req.auth!.businessId, formId);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="qrflow-submissions.csv"');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(csv);
}

export async function downloadAttachment(req: Request, res: Response) {
  const submission = await submissionService.getSubmissionById(
    req.auth!.businessId,
    String(req.params.id),
  );

  const storedName = String(req.params.filename);
  const attachments = Array.isArray(submission.attachments)
    ? (submission.attachments as Array<{ storedName: string; originalName: string; mimeType: string }>)
    : [];

  const match = attachments.find((a) => a.storedName === storedName);
  if (!match) {
    throw Errors.notFound('Attachment not found for this submission');
  }

  const filePath = resolveSafeUploadPath('attachments', storedName);
  const data = await fs.readFile(filePath).catch(() => {
    throw Errors.notFound('Attachment file missing on disk');
  });

  res.setHeader('Content-Type', match.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${match.originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(data);
}
