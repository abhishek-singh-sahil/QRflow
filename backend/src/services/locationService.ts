import crypto from 'node:crypto';
import { LocationType } from '../types/enums.js';
import { Errors } from '../utils/errors.js';
import { generateRandomToken } from '../utils/crypto.js';
import { sanitizeText, slugify } from '../utils/sanitize.js';
import {
  BusinessLocation,
  Form,
  QRCode,
  Submission,
  parseObjectId,
} from '../models/index.js';

export async function listLocations(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const locations = await BusinessLocation.find({
    businessId: bizObjId,
    archivedAt: null,
  }).sort({ locationType: 1, code: 1 });

  // Lazily backfill unguessable qrToken for existing rooms/tables
  for (const loc of locations) {
    if (!loc.qrToken) {
      loc.qrToken = crypto.randomBytes(12).toString('base64url');
      await loc.save();
    }
  }

  const locIds = locations.map((l) => l._id);

  const [qrCounts, subCounts] = await Promise.all([
    QRCode.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, locationId: { $in: locIds } } },
      { $group: { _id: '$locationId', count: { $sum: 1 } } },
    ]),
    Submission.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, locationId: { $in: locIds } } },
      { $group: { _id: '$locationId', count: { $sum: 1 } } },
    ]),
  ]);

  const qrMap = new Map(qrCounts.map((q) => [String(q._id), q.count]));
  const subMap = new Map(subCounts.map((s) => [String(s._id), s.count]));

  return locations.map((loc) => ({
    ...loc.toJSON(),
    _count: {
      qrCodes: qrMap.get(loc.id) ?? 0,
      submissions: subMap.get(loc.id) ?? 0,
    },
  }));
}

export async function createLocation(
  businessId: string,
  input: {
    name: string;
    code: string;
    locationType: LocationType;
    branchName?: string | null;
    isActive: boolean;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const normalizedCode = input.code.toLowerCase();

  const existing = await BusinessLocation.findOne({
    businessId: bizObjId,
    code: normalizedCode,
  });

  if (existing && !existing.archivedAt) {
    throw Errors.conflict(`Location code "${normalizedCode}" already exists`);
  }

  if (existing && existing.archivedAt) {
    existing.name = sanitizeText(input.name);
    existing.locationType = input.locationType;
    existing.branchName = input.branchName ? sanitizeText(input.branchName) : null;
    existing.isActive = input.isActive;
    existing.archivedAt = null;
    await existing.save();
    return existing.toJSON();
  }

  const created = await BusinessLocation.create({
    businessId: bizObjId,
    name: sanitizeText(input.name),
    code: normalizedCode,
    locationType: input.locationType,
    branchName: input.branchName ? sanitizeText(input.branchName) : null,
    isActive: input.isActive,
  });

  return created.toJSON();
}

export async function batchCreateLocations(
  businessId: string,
  input: {
    prefix: string;
    startNumber: number;
    endNumber: number;
    padLength: number;
    locationType: LocationType;
    branchName?: string | null;
    formIdForQr?: string;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');

  let targetForm: { _id: any; title: string } | null = null;
  if (input.formIdForQr) {
    const form = await Form.findOne({
      _id: parseObjectId(input.formIdForQr, 'formIdForQr'),
      businessId: bizObjId,
    }).select('_id title');
    if (!form) throw Errors.notFound('Form not found for QR generation');
    targetForm = form;
  }

  const createdLocations = [];

  for (let num = input.startNumber; num <= input.endNumber; num++) {
    const numStr = String(num).padStart(input.padLength, '0');
    const name = `${sanitizeText(input.prefix)} ${numStr}`.trim();
    const code = slugify(`${input.prefix}-${numStr}`);

    const location = await BusinessLocation.findOneAndUpdate(
      { businessId: bizObjId, code },
      {
        $set: {
          name,
          locationType: input.locationType,
          branchName: input.branchName ? sanitizeText(input.branchName) : null,
          archivedAt: null,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    if (targetForm) {
      const existingQr = await QRCode.findOne({
        businessId: bizObjId,
        formId: targetForm._id,
        locationId: location._id,
      });
      if (!existingQr) {
        await QRCode.create({
          businessId: bizObjId,
          formId: targetForm._id,
          locationId: location._id,
          token: generateRandomToken(12),
          label: `${targetForm.title} — ${name}`,
          locationLabel: name,
          isActive: true,
        });
      }
    }

    createdLocations.push(location.toJSON());
  }

  return createdLocations;
}

export async function updateLocation(
  businessId: string,
  locationId: string,
  input: {
    name?: string;
    locationType?: LocationType;
    branchName?: string | null;
    isActive?: boolean;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const locObjId = parseObjectId(locationId, 'locationId');

  const existing = await BusinessLocation.findOne({
    _id: locObjId,
    businessId: bizObjId,
    archivedAt: null,
  });
  if (!existing) throw Errors.notFound('Location not found');

  if (input.name !== undefined) existing.name = sanitizeText(input.name);
  if (input.locationType !== undefined) existing.locationType = input.locationType;
  if (input.branchName !== undefined) {
    existing.branchName = input.branchName ? sanitizeText(input.branchName) : null;
  }
  if (input.isActive !== undefined) existing.isActive = input.isActive;

  await existing.save();
  return existing.toJSON();
}

export async function deleteLocation(businessId: string, locationId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const locObjId = parseObjectId(locationId, 'locationId');

  const existing = await BusinessLocation.findOneAndUpdate(
    { _id: locObjId, businessId: bizObjId },
    { $set: { archivedAt: new Date(), isActive: false } },
  );
  if (!existing) throw Errors.notFound('Location not found');
}

export async function regenerateLocationToken(businessId: string, locationId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const locObjId = parseObjectId(locationId, 'locationId');

  const existing = await BusinessLocation.findOne({
    _id: locObjId,
    businessId: bizObjId,
    archivedAt: null,
  });
  if (!existing) throw Errors.notFound('Location not found');

  existing.qrToken = crypto.randomBytes(12).toString('base64url');
  await existing.save();
  return existing.toJSON();
}
