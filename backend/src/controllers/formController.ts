import type { Request, Response } from 'express';
import { Errors } from '../utils/errors.js';
import { LOGO_UPLOAD_RULES, saveVerifiedUpload } from '../utils/fileSecurity.js';
import { FormStatus } from '../types/enums.js';
import { Business, Form, parseObjectId } from '../models/index.js';
import * as formService from '../services/formService.js';
import * as qrService from '../services/qrService.js';
import * as googleService from '../integrations/googleSheets.js';
import * as submissionService from '../services/submissionService.js';

export async function listForms(req: Request, res: Response) {
  const forms = await formService.listForms(req.auth!.businessId, req.query as any);
  res.json({ forms });
}

export async function getForm(req: Request, res: Response) {
  const form = await formService.getFormById(req.auth!.businessId, String(req.params.id));
  res.json({ form });
}

export async function createForm(req: Request, res: Response) {
  const form = await formService.createForm(
    req.auth!.businessId,
    req.auth!.userId,
    req.body,
  );
  res.status(201).json({ form });
}

export async function updateForm(req: Request, res: Response) {
  const form = await formService.updateForm(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
    req.body,
  );
  res.json({ form });
}

export async function publishForm(req: Request, res: Response) {
  const form = await formService.publishForm(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
  );
  res.json({ form });
}

export async function deactivateForm(req: Request, res: Response) {
  const form = await formService.setFormStatus(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
    FormStatus.INACTIVE,
  );
  res.json({ form });
}

export async function archiveForm(req: Request, res: Response) {
  const form = await formService.setFormStatus(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
    FormStatus.ARCHIVED,
  );
  res.json({ form });
}

export async function duplicateForm(req: Request, res: Response) {
  const form = await formService.duplicateForm(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
  );
  res.status(201).json({ form });
}

export async function deleteForm(req: Request, res: Response) {
  await formService.deleteForm(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
  );
  res.json({ deleted: true });
}

export async function uploadFormLogo(req: Request, res: Response) {
  const formObjId = parseObjectId(String(req.params.id), 'formId');
  const bizObjId = parseObjectId(req.auth!.businessId, 'businessId');

  const existing = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!existing) throw Errors.notFound('Form not found');
  if (!req.file) throw Errors.badRequest('Logo image file is required');

  const saved = await saveVerifiedUpload(req.file, 'logos', LOGO_UPLOAD_RULES);
  const logoUrl = `/api/public/logos/${saved.storedName}`;

  existing.logoUrl = logoUrl;
  await existing.save();

  res.json({ logoUrl: existing.logoUrl });
}

export async function uploadBusinessLogo(req: Request, res: Response) {
  if (!req.file) throw Errors.badRequest('Logo image file is required');
  const saved = await saveVerifiedUpload(req.file, 'logos', LOGO_UPLOAD_RULES);
  const logoUrl = `/api/public/logos/${saved.storedName}`;

  const updated = await Business.findByIdAndUpdate(
    parseObjectId(req.auth!.businessId, 'businessId'),
    { $set: { logoUrl } },
    { new: true },
  );

  res.json({ logoUrl: updated?.logoUrl ?? logoUrl });
}

export async function getFormQr(req: Request, res: Response) {
  const overview = await qrService.getFormQrOverview(
    req.auth!.businessId,
    String(req.params.id),
  );
  res.json(overview);
}

export async function createFormQr(req: Request, res: Response) {
  const qr = await qrService.createFormQr(
    req.auth!.businessId,
    String(req.params.id),
    req.body,
  );
  res.status(201).json({ qrCode: qr });
}

export async function regenerateFormQr(req: Request, res: Response) {
  const qr = await qrService.regenerateQr(
    req.auth!.businessId,
    String(req.params.id),
    req.body?.qrId,
  );
  res.json({ qrCode: qr });
}

export async function updateFormQr(req: Request, res: Response) {
  const qr = await qrService.updateQrStatus(
    req.auth!.businessId,
    String(req.params.id),
    String(req.params.qrId),
    req.body,
  );
  res.json({ qrCode: qr });
}

export async function downloadQrAsset(req: Request, res: Response) {
  const format = req.query.format === 'svg' ? 'svg' : 'png';
  const file = await qrService.getQrImageBuffer(
    req.auth!.businessId,
    String(req.params.id),
    String(req.params.qrId),
    format,
  );
  res.setHeader('Content-Type', file.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(file.data);
}

export async function configureSyncSettings(req: Request, res: Response) {
  const connection = await googleService.configureFormSpreadsheet(
    req.auth!.businessId,
    req.auth!.userId,
    String(req.params.id),
    req.body,
  );
  if (connection.isActive) {
    await submissionService.enqueueUnsyncedFormSubmissions(
      req.auth!.businessId,
      String(req.params.id),
      connection.id,
    );
  }
  res.json({ spreadsheetConnection: connection });
}
