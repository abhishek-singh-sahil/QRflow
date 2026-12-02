import { runInTransaction } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import { generateRandomToken, sha256 } from '../utils/crypto.js';
import { escapeCsvCell, sanitizeText } from '../utils/sanitize.js';
import { FormStatus, SyncJobStatus, SyncStatus } from '../types/enums.js';
import {
  Business,
  BusinessLocation,
  Form,
  QRCode,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  parseObjectId,
} from '../models/index.js';
import {
  validatePublicAnswers,
  type PublishedFieldDef,
} from '../validators/submissionValidators.js';
import { kickSyncWorker, processSyncJobById } from '../jobs/syncWorker.js';
import { recordAudit } from './auditService.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getPublicForm(
  publicId: string,
  options: { qrToken?: string; locationCode?: string },
) {
  const form = await Form.findOne({ publicId });
  if (!form || form.archivedAt) {
    throw Errors.notFound('This form is no longer available', 'FORM_UNAVAILABLE');
  }

  const business = await Business.findOne({ _id: form.businessId, archivedAt: null });
  if (!business) {
    throw Errors.notFound('This form is no longer available', 'FORM_UNAVAILABLE');
  }

  if (form.status !== FormStatus.PUBLISHED) {
    throw Errors.badRequest('This form is currently inactive', undefined, 'FORM_INACTIVE');
  }

  const now = new Date();
  if (form.availableFrom && now < form.availableFrom) {
    throw Errors.badRequest('This form is not yet accepting responses', undefined, 'FORM_NOT_OPEN');
  }
  if (form.availableUntil && now > form.availableUntil) {
    throw Errors.badRequest('This form has closed', undefined, 'FORM_CLOSED');
  }

  let resolvedLocation: { id: string; name: string; code: string } | null = null;
  let resolvedQr: { id: string; locationLabel: string | null } | null = null;

  if (options.qrToken) {
    const qr = await QRCode.findOne({
      token: options.qrToken,
      formId: form._id,
    }).populate('locationId');

    if (!qr || !qr.isActive) {
      throw Errors.badRequest('This QR code has been disabled', undefined, 'QR_DISABLED');
    }

    const locDoc =
      qr.locationId && typeof qr.locationId === 'object' && 'code' in qr.locationId
        ? (qr.locationId as any)
        : null;

    resolvedQr = {
      id: qr.id,
      locationLabel: qr.locationLabel ?? locDoc?.name ?? null,
    };
    if (locDoc) {
      resolvedLocation = {
        id: locDoc.id,
        name: locDoc.name,
        code: locDoc.code,
      };
    }

    await QRCode.updateOne(
      { _id: qr._id },
      { $inc: { scanCount: 1 }, $set: { lastScannedAt: new Date() } },
    );
  } else if (options.locationCode) {
    const loc = await BusinessLocation.findOne({
      businessId: form.businessId,
      code: options.locationCode.toLowerCase(),
      isActive: true,
      archivedAt: null,
    });
    if (loc) {
      resolvedLocation = { id: loc.id, name: loc.name, code: loc.code };
    }
  }

  const publishedFields =
    Array.isArray(form.publishedSchema) && form.publishedSchema.length > 0
      ? form.publishedSchema
      : [...form.fields]
          .sort((a, b) => a.order - b.order)
          .map((f) => ({
            key: f.key,
            type: f.type,
            label: f.label,
            placeholder: f.placeholder,
            helpText: f.helpText,
            defaultValue: f.defaultValue,
            required: f.required,
            order: f.order,
            config: f.config,
          }));

  return {
    publicId: form.publicId,
    title: form.title,
    description: form.description,
    successMessage: form.successMessage,
    privacyNotice:
      form.privacyNotice ??
      business.privacyNotice ??
      'Your response is shared securely with the venue management team.',
    requireConsent: form.requireConsent,
    consentLabel:
      form.consentLabel ?? 'I consent to sharing this feedback with the venue.',
    enableCaptcha: form.enableCaptcha,
    business: {
      name: business.name,
      category: business.category,
      logoUrl: form.logoUrl ?? business.logoUrl,
      brandColor: form.brandColor ?? business.brandColor,
      accentColor: business.accentColor,
    },
    location: resolvedLocation,
    locationLabel: resolvedQr?.locationLabel ?? resolvedLocation?.name ?? null,
    fields: publishedFields,
  };
}

export async function submitPublicForm(
  publicId: string,
  input: {
    answers: Record<string, unknown>;
    qrToken?: string;
    locationCode?: string;
    consentGiven: boolean;
    idempotencyKey?: string;
    _hp_field?: string;
    captchaAnswer?: string;
    captchaExpected?: string;
    attachments?: Array<{
      fieldKey: string;
      storedName: string;
      originalName: string;
      mimeType: string;
      size: number;
    }>;
    ipAddress?: string;
    userAgent?: string;
  },
) {
  if (input._hp_field && input._hp_field.trim().length > 0) {
    throw Errors.badRequest('Submission rejected', undefined, 'BOT_DETECTED');
  }

  const form = await Form.findOne({ publicId });
  if (!form || form.archivedAt) {
    throw Errors.notFound('Form not found', 'FORM_UNAVAILABLE');
  }

  const business = await Business.findOne({ _id: form.businessId, archivedAt: null }).select('_id');
  if (!business) {
    throw Errors.notFound('Form not found', 'FORM_UNAVAILABLE');
  }

  if (form.status !== FormStatus.PUBLISHED) {
    throw Errors.badRequest(
      'This form is currently not accepting submissions',
      undefined,
      'FORM_INACTIVE',
    );
  }

  const now = new Date();
  if (form.availableFrom && now < form.availableFrom) {
    throw Errors.badRequest('This form is not yet open', undefined, 'FORM_NOT_OPEN');
  }
  if (form.availableUntil && now > form.availableUntil) {
    throw Errors.badRequest('This form has closed', undefined, 'FORM_CLOSED');
  }

  if (form.requireConsent && !input.consentGiven) {
    throw Errors.badRequest('Please provide consent before submitting', undefined, 'CONSENT_REQUIRED');
  }

  if (form.enableCaptcha) {
    if (
      !input.captchaAnswer ||
      !input.captchaExpected ||
      input.captchaAnswer !== input.captchaExpected
    ) {
      throw Errors.badRequest('Verification challenge failed', undefined, 'CAPTCHA_FAILED');
    }
  }

  if (input.idempotencyKey) {
    const existing = await Submission.findOne({
      formId: form._id,
      idempotencyKey: input.idempotencyKey,
    });
    if (existing) {
      return {
        submissionId: existing.id,
        duplicate: true,
        successMessage: form.successMessage,
        submittedAt: existing.submittedAt,
      };
    }
  }

  const schemaFields = (
    Array.isArray(form.publishedSchema) && form.publishedSchema.length > 0
      ? form.publishedSchema
      : [...form.fields].sort((a, b) => a.order - b.order)
  ) as PublishedFieldDef[];

  const validation = validatePublicAnswers(schemaFields, input.answers);
  if (!validation.valid) {
    throw Errors.badRequest(
      'Please check the highlighted form fields',
      validation.errors,
      'FIELD_VALIDATION_ERROR',
    );
  }

  let qrCodeId = null;
  let locationId = null;
  let locationLabel: string | null = null;

  if (input.qrToken) {
    const qr = await QRCode.findOne({
      token: input.qrToken,
      formId: form._id,
    }).populate('locationId');
    if (!qr || !qr.isActive) {
      throw Errors.badRequest('This QR code is disabled', undefined, 'QR_DISABLED');
    }
    const locDoc =
      qr.locationId && typeof qr.locationId === 'object' && 'name' in qr.locationId
        ? (qr.locationId as any)
        : null;
    qrCodeId = qr._id;
    locationId = locDoc ? locDoc._id : qr.locationId;
    locationLabel = qr.locationLabel ?? locDoc?.name ?? null;
  } else if (input.locationCode) {
    const loc = await BusinessLocation.findOne({
      businessId: form.businessId,
      code: input.locationCode.toLowerCase(),
      isActive: true,
      archivedAt: null,
    });
    if (loc) {
      locationId = loc._id;
      locationLabel = loc.name;
    }
  }

  const spreadsheetConn = await SpreadsheetConnection.findOne({
    formId: form._id,
    businessId: form.businessId,
    isActive: true,
  });
  const hasSheetSync = Boolean(spreadsheetConn);

  const created = await runInTransaction(async (tx) => {
    const [submission] = await Submission.create(
      [
        {
          businessId: form.businessId,
          formId: form._id,
          qrCodeId,
          locationId,
          locationLabel: locationLabel ? sanitizeText(locationLabel) : null,
          idempotencyKey: input.idempotencyKey ?? null,
          answers: validation.sanitized,
          attachments: input.attachments ?? null,
          consentGiven: input.consentGiven,
          submittedIpHash: input.ipAddress ? sha256(input.ipAddress) : null,
          userAgent: input.userAgent?.slice(0, 255) ?? null,
          syncStatus: hasSheetSync ? SyncStatus.PENDING : SyncStatus.NOT_CONFIGURED,
          submittedAt: new Date(),
        },
      ],
      { session: tx },
    );

    if (qrCodeId) {
      await QRCode.updateOne(
        { _id: qrCodeId },
        { $inc: { submissionCount: 1 } },
        { session: tx },
      );
    }

    if (hasSheetSync && spreadsheetConn) {
      await SyncJob.create(
        [
          {
            businessId: form.businessId,
            submissionId: submission!._id,
            spreadsheetConnectionId: spreadsheetConn._id,
            status: SyncJobStatus.PENDING,
            idempotencyToken: generateRandomToken(16),
          },
        ],
        { session: tx },
      );
    }

    return submission!;
  });

  if (hasSheetSync) {
    kickSyncWorker();
  }

  return {
    submissionId: created.id,
    duplicate: false,
    successMessage: form.successMessage,
    submittedAt: created.submittedAt,
  };
}

export async function listSubmissions(
  businessId: string,
  query: {
    page: number;
    pageSize: number;
    formId?: string;
    location?: string;
    syncStatus?: SyncStatus;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    sort: 'asc' | 'desc';
    includeArchived?: string;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const filter: Record<string, unknown> = {
    businessId: bizObjId,
  };

  if (query.includeArchived !== 'true') {
    filter.archivedAt = null;
  }
  if (query.formId) {
    filter.formId = parseObjectId(query.formId, 'formId');
  }
  if (query.syncStatus) {
    filter.syncStatus = query.syncStatus;
  }
  if (query.location) {
    filter.locationLabel = new RegExp(escapeRegex(query.location.trim()), 'i');
  }
  if (query.dateFrom || query.dateTo) {
    const dateCond: Record<string, Date> = {};
    if (query.dateFrom) dateCond.$gte = new Date(query.dateFrom);
    if (query.dateTo) dateCond.$lte = new Date(query.dateTo);
    filter.submittedAt = dateCond;
  }

  if (query.search) {
    const term = query.search.trim();
    const rx = new RegExp(escapeRegex(term), 'i');

    const matchingForms = await Form.find({
      businessId: bizObjId,
      title: rx,
    }).select('_id');

    const safeTermLiteral = term.toLowerCase();
    filter.$or = [
      { locationLabel: rx },
      { formId: { $in: matchingForms.map((f) => f._id) } },
      {
        $where: undefined,
      },
    ];
    // Safe MongoDB expression to match stringified answers without JS execution ($where removed)
    filter.$or = [
      { locationLabel: rx },
      { formId: { $in: matchingForms.map((f) => f._id) } },
      {
        $expr: {
          $gt: [
            {
              $size: {
                $filter: {
                  input: { $objectToArray: { $ifNull: ['$answers', {}] } },
                  as: 'item',
                  cond: {
                    $regexMatch: {
                      input: { $toString: { $ifNull: ['$$item.v', ''] } },
                      regex: escapeRegex(safeTermLiteral),
                      options: 'i',
                    },
                  },
                },
              },
            },
            0,
          ],
        },
      },
    ];
  }

  const sortDir = query.sort === 'asc' ? 1 : -1;
  const skip = (query.page - 1) * query.pageSize;

  const [total, docs] = await Promise.all([
    Submission.countDocuments(filter),
    Submission.find(filter)
      .sort({ submittedAt: sortDir })
      .skip(skip)
      .limit(query.pageSize)
      .populate({ path: 'formId', select: 'title fields' }),
  ]);

  const subIds = docs.map((d) => d._id);
  const jobs = await SyncJob.find({
    businessId: bizObjId,
    submissionId: { $in: subIds },
  }).select('submissionId status retryCount errorCategory lastErrorMessage syncedAt');

  const jobMap = new Map(jobs.map((j) => [j.submissionId.toString(), j.toJSON()]));

  const items = docs.map((doc) => {
    const json = doc.toJSON() as any;
    const populatedForm = doc.formId as unknown as {
      id?: string;
      title?: string;
      fields?: Array<{ key: string; label: string; type: string; order: number }>;
    } | null;

    if (populatedForm && typeof populatedForm === 'object' && 'title' in populatedForm) {
      json.formId = populatedForm.id;
      json.form = {
        id: populatedForm.id,
        title: populatedForm.title,
        fields: [...(populatedForm.fields ?? [])]
          .sort((a, b) => a.order - b.order)
          .map((f) => ({ key: f.key, label: f.label, type: f.type })),
      };
    }

    json.syncJob = jobMap.get(doc.id) ?? null;
    return json;
  });

  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getSubmissionById(businessId: string, submissionId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const subObjId = parseObjectId(submissionId, 'submissionId');

  const submission = await Submission.findOne({ _id: subObjId, businessId: bizObjId })
    .populate({ path: 'formId' })
    .populate({ path: 'locationId' })
    .populate({ path: 'qrCodeId', select: 'label locationLabel' });

  if (!submission) throw Errors.notFound('Submission not found');

  const syncJob = await SyncJob.findOne({
    submissionId: submission._id,
    businessId: bizObjId,
  });

  const json = submission.toJSON() as any;
  const formDoc = submission.formId as any;
  const locDoc = submission.locationId as any;
  const qrDoc = submission.qrCodeId as any;

  json.form = formDoc && 'title' in formDoc ? formDoc.toJSON() : null;
  json.location = locDoc && 'name' in locDoc ? locDoc.toJSON() : null;
  json.qrCode = qrDoc && 'label' in qrDoc ? qrDoc.toJSON() : null;
  json.syncJob = syncJob ? syncJob.toJSON() : null;

  return json;
}

export async function archiveSubmission(
  businessId: string,
  userId: string,
  submissionId: string,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const subObjId = parseObjectId(submissionId, 'submissionId');

  const updated = await Submission.findOneAndUpdate(
    { _id: subObjId, businessId: bizObjId },
    { $set: { archivedAt: new Date() } },
    { new: true },
  );
  if (!updated) throw Errors.notFound('Submission not found');

  await recordAudit({
    businessId,
    userId,
    action: 'SUBMISSION_ARCHIVED',
    resourceType: 'Submission',
    resourceId: submissionId,
  });

  return updated.toJSON();
}

export async function retrySubmissionSync(
  businessId: string,
  userId: string,
  submissionId: string,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const subObjId = parseObjectId(submissionId, 'submissionId');

  const submission = await Submission.findOne({ _id: subObjId, businessId: bizObjId });
  if (!submission) throw Errors.notFound('Submission not found');

  const conn = await SpreadsheetConnection.findOne({
    formId: submission.formId,
    businessId: bizObjId,
    isActive: true,
  });
  if (!conn) {
    throw Errors.badRequest('No active Google Spreadsheet is linked to this form');
  }

  let syncJob = await SyncJob.findOne({
    submissionId: submission._id,
    businessId: bizObjId,
  });

  if (!syncJob) {
    syncJob = await SyncJob.create({
      businessId: bizObjId,
      submissionId: submission._id,
      spreadsheetConnectionId: conn._id,
      status: SyncJobStatus.PENDING,
      idempotencyToken: generateRandomToken(16),
    });
  } else {
    syncJob.status = SyncJobStatus.PENDING;
    syncJob.nextRunAt = new Date();
    syncJob.retryCount = 0;
    await syncJob.save();
  }

  await recordAudit({
    businessId,
    userId,
    action: 'SUBMISSION_SYNC_RETRIED',
    resourceType: 'SyncJob',
    resourceId: syncJob.id,
  });

  const succeeded = await processSyncJobById(syncJob.id);
  return { retried: true, synced: succeeded };
}

export async function exportSubmissionsCsv(
  businessId: string,
  formId?: string,
): Promise<string> {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const filter: Record<string, unknown> = {
    businessId: bizObjId,
    archivedAt: null,
  };
  if (formId) {
    filter.formId = parseObjectId(formId, 'formId');
  }

  const submissions = await Submission.find(filter)
    .sort({ submittedAt: -1 })
    .limit(5000)
    .populate({ path: 'formId', select: 'title fields' });

  const fieldKeys = new Map<string, string>();
  for (const sub of submissions) {
    const formDoc = sub.formId as any;
    const fields = [...(formDoc?.fields ?? [])].sort((a: any, b: any) => a.order - b.order);
    for (const f of fields) {
      if (!fieldKeys.has(f.key)) fieldKeys.set(f.key, f.label);
    }
  }

  const dynamicHeaders = Array.from(fieldKeys.entries());
  const headerRow = [
    'Submission ID',
    'Form',
    'Submitted At',
    'Location',
    'Sync Status',
    ...dynamicHeaders.map(([, label]) => label),
  ]
    .map(escapeCsvCell)
    .join(',');

  const lines = [headerRow];

  for (const sub of submissions) {
    const formDoc = sub.formId as any;
    const answers = sub.answers ?? {};
    const row = [
      sub.id,
      formDoc?.title ?? '',
      sub.submittedAt.toISOString(),
      sub.locationLabel ?? '',
      sub.syncStatus,
      ...dynamicHeaders.map(([key]) => {
        const val = answers[key];
        if (val === undefined || val === null) return '';
        if (Array.isArray(val)) return val.join('; ');
        return String(val);
      }),
    ]
      .map(escapeCsvCell)
      .join(',');
    lines.push(row);
  }

  return lines.join('\r\n');
}

export async function enqueueUnsyncedFormSubmissions(
  businessId: string,
  formId: string,
  spreadsheetConnectionId: string,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');
  const connObjId = parseObjectId(spreadsheetConnectionId, 'spreadsheetConnectionId');

  const unsynced = await Submission.find({
    businessId: bizObjId,
    formId: formObjId,
    archivedAt: null,
    syncStatus: { $in: [SyncStatus.NOT_CONFIGURED, SyncStatus.FAILED, SyncStatus.PENDING] },
  })
    .sort({ submittedAt: 1 })
    .limit(100);

  let queued = 0;
  for (const sub of unsynced) {
    const existingJob = await SyncJob.findOne({ submissionId: sub._id });
    if (!existingJob) {
      await SyncJob.create({
        businessId: bizObjId,
        submissionId: sub._id,
        spreadsheetConnectionId: connObjId,
        status: SyncJobStatus.PENDING,
        idempotencyToken: generateRandomToken(16),
      });
      await Submission.updateOne({ _id: sub._id }, { $set: { syncStatus: SyncStatus.PENDING } });
      queued++;
    } else if (existingJob.status === SyncJobStatus.FAILED) {
      existingJob.spreadsheetConnectionId = connObjId;
      existingJob.status = SyncJobStatus.PENDING;
      existingJob.nextRunAt = new Date();
      existingJob.retryCount = 0;
      await existingJob.save();
      queued++;
    }
  }

  if (queued > 0) {
    kickSyncWorker();
  }
  return { queued };
}
