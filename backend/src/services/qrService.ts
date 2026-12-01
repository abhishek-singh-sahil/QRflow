import QRCodeLib from 'qrcode';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { generateRandomToken } from '../utils/crypto.js';
import { sanitizeText } from '../utils/sanitize.js';
import {
  Business,
  BusinessLocation,
  Form,
  QRCode,
  parseObjectId,
} from '../models/index.js';

export function buildPublicFormUrl(
  publicId: string,
  qrToken?: string,
  locationCode?: string,
): string {
  const url = new URL(`/f/${publicId}`, env.APP_URL);
  if (qrToken) url.searchParams.set('qr', qrToken);
  if (locationCode) url.searchParams.set('loc', locationCode);
  return url.toString();
}

export async function renderQrAssets(targetUrl: string) {
  const [svg, pngDataUrl] = await Promise.all([
    QRCodeLib.toString(targetUrl, {
      type: 'svg',
      margin: 2,
      width: 320,
      color: {
        dark: '#34251E',
        light: '#FFFFFF',
      },
    }),
    QRCodeLib.toDataURL(targetUrl, {
      margin: 2,
      width: 640,
      color: {
        dark: '#34251E',
        light: '#FFFFFF',
      },
    }),
  ]);

  return { svg, pngDataUrl };
}

export async function getFormQrOverview(businessId: string, formId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  const [business, qrCodes] = await Promise.all([
    Business.findById(bizObjId).select('name logoUrl brandColor'),
    QRCode.find({ formId: form._id, businessId: bizObjId })
      .sort({ createdAt: 1 })
      .populate('locationId'),
  ]);

  const qrCodesWithAssets = await Promise.all(
    qrCodes.map(async (qr) => {
      const locDoc =
        qr.locationId && typeof qr.locationId === 'object' && 'code' in qr.locationId
          ? (qr.locationId as any)
          : null;

      const publicUrl = buildPublicFormUrl(form.publicId, qr.token, locDoc?.code);
      const assets = await renderQrAssets(publicUrl);
      const json = qr.toJSON() as any;

      return {
        ...json,
        locationId: locDoc ? locDoc.id : null,
        location: locDoc ? locDoc.toJSON() : null,
        publicUrl,
        svg: assets.svg,
        pngDataUrl: assets.pngDataUrl,
      };
    }),
  );

  return {
    form: {
      id: form.id,
      publicId: form.publicId,
      title: form.title,
      status: form.status,
      logoUrl: form.logoUrl ?? business?.logoUrl ?? null,
      brandColor: form.brandColor ?? business?.brandColor ?? '#49352A',
      businessName: business?.name ?? '',
    },
    qrCodes: qrCodesWithAssets,
  };
}

export async function createFormQr(
  businessId: string,
  formId: string,
  input: { label: string; locationId?: string | null; locationLabel?: string | null },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  let resolvedLocationId = null;
  let resolvedLocationLabel = input.locationLabel ? sanitizeText(input.locationLabel) : null;
  let resolvedLocationCode: string | undefined;
  let locDocJson: any = null;

  if (input.locationId) {
    const location = await BusinessLocation.findOne({
      _id: parseObjectId(input.locationId, 'locationId'),
      businessId: bizObjId,
      archivedAt: null,
    });
    if (!location) throw Errors.notFound('Location not found');
    resolvedLocationId = location._id;
    resolvedLocationLabel = location.name;
    resolvedLocationCode = location.code;
    locDocJson = location.toJSON();
  }

  const qr = await QRCode.create({
    businessId: bizObjId,
    formId: form._id,
    locationId: resolvedLocationId,
    token: generateRandomToken(12),
    label: sanitizeText(input.label),
    locationLabel: resolvedLocationLabel,
    isActive: true,
  });

  const publicUrl = buildPublicFormUrl(form.publicId, qr.token, resolvedLocationCode);
  const assets = await renderQrAssets(publicUrl);

  return {
    ...qr.toJSON(),
    location: locDocJson,
    publicUrl,
    ...assets,
  };
}

export async function regenerateQr(businessId: string, formId: string, qrId?: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  const target = qrId
    ? await QRCode.findOne({
        _id: parseObjectId(qrId, 'qrId'),
        formId: form._id,
        businessId: bizObjId,
      })
    : await QRCode.findOne({ formId: form._id, businessId: bizObjId }).sort({ createdAt: 1 });

  if (!target) throw Errors.notFound('QR code not found');

  target.token = generateRandomToken(12);
  await target.save();
  await target.populate('locationId');

  const locDoc =
    target.locationId && typeof target.locationId === 'object' && 'code' in target.locationId
      ? (target.locationId as any)
      : null;

  const publicUrl = buildPublicFormUrl(form.publicId, target.token, locDoc?.code);
  const assets = await renderQrAssets(publicUrl);

  return {
    ...target.toJSON(),
    location: locDoc ? locDoc.toJSON() : null,
    publicUrl,
    ...assets,
  };
}

export async function updateQrStatus(
  businessId: string,
  formId: string,
  qrId: string,
  input: { label?: string; isActive?: boolean },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');
  const qrObjId = parseObjectId(qrId, 'qrId');

  const existing = await QRCode.findOne({
    _id: qrObjId,
    formId: formObjId,
    businessId: bizObjId,
  });
  if (!existing) throw Errors.notFound('QR code not found');

  if (input.label !== undefined) existing.label = sanitizeText(input.label);
  if (input.isActive !== undefined) existing.isActive = input.isActive;
  await existing.save();

  return existing.toJSON();
}

export async function getQrImageBuffer(
  businessId: string,
  formId: string,
  qrId: string,
  format: 'png' | 'svg',
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');
  const qrObjId = parseObjectId(qrId, 'qrId');

  const qr = await QRCode.findOne({
    _id: qrObjId,
    formId: formObjId,
    businessId: bizObjId,
  }).populate('locationId');

  if (!qr) throw Errors.notFound('QR code not found');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  const locDoc =
    qr.locationId && typeof qr.locationId === 'object' && 'code' in qr.locationId
      ? (qr.locationId as any)
      : null;

  const publicUrl = buildPublicFormUrl(form.publicId, qr.token, locDoc?.code);

  if (format === 'svg') {
    const svg = await QRCodeLib.toString(publicUrl, {
      type: 'svg',
      margin: 2,
      width: 512,
      color: { dark: '#34251E', light: '#FFFFFF' },
    });
    return {
      contentType: 'image/svg+xml',
      data: Buffer.from(svg, 'utf8'),
      filename: `${qr.label}.svg`,
    };
  }

  const png = await QRCodeLib.toBuffer(publicUrl, {
    margin: 2,
    width: 1024,
    color: { dark: '#34251E', light: '#FFFFFF' },
  });
  return {
    contentType: 'image/png',
    data: png,
    filename: `${qr.label}.png`,
  };
}
