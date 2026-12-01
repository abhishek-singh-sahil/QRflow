import { runInTransaction } from '../config/database.js';
import { Errors } from '../utils/errors.js';
import { generatePublicId, generateRandomToken } from '../utils/crypto.js';
import { sanitizeText } from '../utils/sanitize.js';
import { FormStatus } from '../types/enums.js';
import {
  Form,
  QRCode,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  parseObjectId,
} from '../models/index.js';
import { FORM_TEMPLATES, type TemplateId } from './formTemplates.js';
import { recordAudit } from './auditService.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listForms(
  businessId: string,
  filters: { status?: FormStatus; search?: string },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const query: Record<string, unknown> = {
    businessId: bizObjId,
    archivedAt: filters.status === FormStatus.ARCHIVED ? { $ne: null } : null,
  };

  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search.trim()), 'i');
    query.$or = [{ title: rx }, { description: rx }];
  }

  const forms = await Form.find(query).sort({ updatedAt: -1 });
  const formIds = forms.map((f) => f._id);

  const [subCounts, qrCounts, connections, firstQrs] = await Promise.all([
    Submission.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, formId: { $in: formIds } } },
      { $group: { _id: '$formId', count: { $sum: 1 } } },
    ]),
    QRCode.aggregate<{ _id: any; count: number }>([
      { $match: { businessId: bizObjId, formId: { $in: formIds } } },
      { $group: { _id: '$formId', count: { $sum: 1 } } },
    ]),
    SpreadsheetConnection.find({ businessId: bizObjId, formId: { $in: formIds } }),
    QRCode.find({ businessId: bizObjId, formId: { $in: formIds } }).sort({ createdAt: 1 }),
  ]);

  const subMap = new Map(subCounts.map((s) => [String(s._id), s.count]));
  const qrMap = new Map(qrCounts.map((q) => [String(q._id), q.count]));
  const connMap = new Map(connections.map((c) => [c.formId.toString(), c.toJSON()]));
  const firstQrMap = new Map<string, ReturnType<typeof firstQrs[0]['toJSON']>>();
  for (const qr of firstQrs) {
    const fId = qr.formId.toString();
    if (!firstQrMap.has(fId)) {
      firstQrMap.set(fId, qr.toJSON());
    }
  }

  return forms.map((f) => {
    const json = f.toJSON() as any;
    const qrItem = firstQrMap.get(f.id);
    return {
      ...json,
      _count: {
        fields: f.fields.length,
        submissions: subMap.get(f.id) ?? 0,
        qrCodes: qrMap.get(f.id) ?? 0,
      },
      spreadsheetConnection: connMap.get(f.id) ?? null,
      qrCodes: qrItem ? [qrItem] : [],
    };
  });
}

export async function getFormById(businessId: string, formId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) {
    throw Errors.notFound('Form not found');
  }

  const [qrCodes, spreadsheetConnection, submissionCount] = await Promise.all([
    QRCode.find({ formId: form._id, businessId: bizObjId })
      .sort({ createdAt: 1 })
      .populate('locationId'),
    SpreadsheetConnection.findOne({ formId: form._id, businessId: bizObjId }),
    Submission.countDocuments({ formId: form._id, businessId: bizObjId }),
  ]);

  const formJson = form.toJSON() as any;
  formJson.fields = [...(formJson.fields ?? [])].sort((a: any, b: any) => a.order - b.order);

  return {
    ...formJson,
    qrCodes: qrCodes.map((q) => {
      const qJson = q.toJSON() as any;
      qJson.location = q.locationId && typeof q.locationId === 'object' && 'name' in q.locationId
        ? (q.locationId as any).toJSON()
        : null;
      return qJson;
    }),
    spreadsheetConnection: spreadsheetConnection ? spreadsheetConnection.toJSON() : null,
    _count: { submissions: submissionCount },
  };
}

export async function createForm(
  businessId: string,
  userId: string,
  input: {
    title: string;
    description?: string | null;
    category: string;
    template: TemplateId;
    successMessage?: string;
    privacyNotice?: string | null;
    requireConsent: boolean;
    consentLabel?: string | null;
    enableCaptcha: boolean;
    fields?: Array<{
      key: string;
      type: any;
      label: string;
      placeholder?: string | null;
      helpText?: string | null;
      defaultValue?: string | null;
      required: boolean;
      order: number;
      config: Record<string, unknown>;
    }>;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const userObjId = parseObjectId(userId, 'userId');
  const publicId = generatePublicId();
  const qrToken = generateRandomToken(12);

  const templateFields = FORM_TEMPLATES[input.template] ?? [];
  const fieldsToCreate =
    input.fields && input.fields.length > 0
      ? input.fields
      : templateFields.map((f, idx) => ({
          key: f.key,
          type: f.type,
          label: f.label,
          placeholder: f.placeholder ?? null,
          helpText: f.helpText ?? null,
          defaultValue: null,
          required: f.required,
          order: idx,
          config: f.config ?? {},
        }));

  const normalizedFields = fieldsToCreate.map((f, index) => ({
    key: f.key,
    type: f.type,
    label: sanitizeText(f.label),
    placeholder: f.placeholder ? sanitizeText(f.placeholder) : null,
    helpText: f.helpText ? sanitizeText(f.helpText) : null,
    defaultValue: f.defaultValue ? sanitizeText(f.defaultValue) : null,
    required: f.required,
    order: index,
    config: f.config ?? {},
  }));

  const { form, qr } = await runInTransaction(async (tx) => {
    const [createdForm] = await Form.create(
      [
        {
          businessId: bizObjId,
          publicId,
          title: sanitizeText(input.title),
          description: input.description ? sanitizeText(input.description) : null,
          category: sanitizeText(input.category),
          status: FormStatus.DRAFT,
          successMessage: input.successMessage
            ? sanitizeText(input.successMessage)
            : 'Thank you for sharing your feedback with us.',
          privacyNotice: input.privacyNotice ? sanitizeText(input.privacyNotice) : null,
          requireConsent: input.requireConsent,
          consentLabel: input.consentLabel ? sanitizeText(input.consentLabel) : null,
          enableCaptcha: input.enableCaptcha,
          createdById: userObjId,
          fields: normalizedFields,
        },
      ],
      { session: tx },
    );

    const [createdQr] = await QRCode.create(
      [
        {
          businessId: bizObjId,
          formId: createdForm!._id,
          token: qrToken,
          label: `${sanitizeText(input.title)} — Main QR`,
          isActive: true,
        },
      ],
      { session: tx },
    );

    return { form: createdForm!, qr: createdQr! };
  });

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_CREATED',
    resourceType: 'Form',
    resourceId: form.id,
    metadata: { template: input.template },
  });

  return {
    ...form.toJSON(),
    qrCodes: [qr.toJSON()],
  };
}

export async function updateForm(
  businessId: string,
  userId: string,
  formId: string,
  input: {
    title?: string;
    description?: string | null;
    category?: string;
    brandColor?: string | null;
    successMessage?: string;
    privacyNotice?: string | null;
    requireConsent?: boolean;
    consentLabel?: string | null;
    enableCaptcha?: boolean;
    availableFrom?: string | null;
    availableUntil?: string | null;
    fields?: Array<{
      key: string;
      type: any;
      label: string;
      placeholder?: string | null;
      helpText?: string | null;
      defaultValue?: string | null;
      required: boolean;
      order: number;
      config: Record<string, unknown>;
    }>;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const existing = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!existing) {
    throw Errors.notFound('Form not found');
  }

  if (input.title !== undefined) existing.title = sanitizeText(input.title);
  if (input.description !== undefined) {
    existing.description = input.description ? sanitizeText(input.description) : null;
  }
  if (input.category !== undefined) existing.category = sanitizeText(input.category);
  if (input.brandColor !== undefined) existing.brandColor = input.brandColor;
  if (input.successMessage !== undefined) existing.successMessage = sanitizeText(input.successMessage);
  if (input.privacyNotice !== undefined) {
    existing.privacyNotice = input.privacyNotice ? sanitizeText(input.privacyNotice) : null;
  }
  if (input.requireConsent !== undefined) existing.requireConsent = input.requireConsent;
  if (input.consentLabel !== undefined) {
    existing.consentLabel = input.consentLabel ? sanitizeText(input.consentLabel) : null;
  }
  if (input.enableCaptcha !== undefined) existing.enableCaptcha = input.enableCaptcha;
  if (input.availableFrom !== undefined) {
    existing.availableFrom = input.availableFrom ? new Date(input.availableFrom) : null;
  }
  if (input.availableUntil !== undefined) {
    existing.availableUntil = input.availableUntil ? new Date(input.availableUntil) : null;
  }

  if (input.fields) {
    existing.fields = input.fields.map((f, index) => ({
      formId: existing._id,
      key: f.key,
      type: f.type,
      label: sanitizeText(f.label),
      placeholder: f.placeholder ? sanitizeText(f.placeholder) : null,
      helpText: f.helpText ? sanitizeText(f.helpText) : null,
      defaultValue: f.defaultValue ? sanitizeText(f.defaultValue) : null,
      required: f.required,
      order: index,
      config: f.config ?? {},
    }));
  }

  if (existing.status === FormStatus.PUBLISHED) {
    existing.publishedSchema = existing.fields.map((f) => ({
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
    existing.publishedVersion += 1;
  }

  await existing.save();

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_UPDATED',
    resourceType: 'Form',
    resourceId: formId,
  });

  return getFormById(businessId, formId);
}

export async function publishForm(businessId: string, userId: string, formId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId, archivedAt: null });
  if (!form) throw Errors.notFound('Form not found');
  if (form.fields.length === 0) {
    throw Errors.badRequest('Add at least one field before publishing a form');
  }

  const ordered = [...form.fields].sort((a, b) => a.order - b.order);
  form.status = FormStatus.PUBLISHED;
  form.publishedVersion += 1;
  form.publishedSchema = ordered.map((f) => ({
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

  await form.save();

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_PUBLISHED',
    resourceType: 'Form',
    resourceId: formId,
  });

  return getFormById(businessId, formId);
}

export async function setFormStatus(
  businessId: string,
  userId: string,
  formId: string,
  status: FormStatus,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const updated = await Form.findOneAndUpdate(
    { _id: formObjId, businessId: bizObjId },
    {
      $set: {
        status,
        archivedAt: status === FormStatus.ARCHIVED ? new Date() : null,
      },
    },
    { new: true },
  );
  if (!updated) throw Errors.notFound('Form not found');

  await recordAudit({
    businessId,
    userId,
    action: `FORM_STATUS_${status}`,
    resourceType: 'Form',
    resourceId: formId,
  });

  return updated.toJSON();
}

export async function duplicateForm(businessId: string, userId: string, formId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const source = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!source) throw Errors.notFound('Form not found');

  const { copy, qr } = await runInTransaction(async (tx) => {
    const [createdCopy] = await Form.create(
      [
        {
          businessId: bizObjId,
          publicId: generatePublicId(),
          title: `${source.title} (Copy)`,
          description: source.description,
          category: source.category,
          status: FormStatus.DRAFT,
          logoUrl: source.logoUrl,
          brandColor: source.brandColor,
          successMessage: source.successMessage,
          privacyNotice: source.privacyNotice,
          requireConsent: source.requireConsent,
          consentLabel: source.consentLabel,
          enableCaptcha: source.enableCaptcha,
          createdById: parseObjectId(userId, 'userId'),
          fields: [...source.fields]
            .sort((a, b) => a.order - b.order)
            .map((f, index) => ({
              key: f.key,
              type: f.type,
              label: f.label,
              placeholder: f.placeholder,
              helpText: f.helpText,
              defaultValue: f.defaultValue,
              required: f.required,
              order: index,
              config: f.config ?? {},
            })),
        },
      ],
      { session: tx },
    );

    const [createdQr] = await QRCode.create(
      [
        {
          businessId: bizObjId,
          formId: createdCopy!._id,
          token: generateRandomToken(12),
          label: `${source.title} (Copy) — Main QR`,
          isActive: true,
        },
      ],
      { session: tx },
    );

    return { copy: createdCopy!, qr: createdQr! };
  });

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_DUPLICATED',
    resourceType: 'Form',
    resourceId: copy.id,
    metadata: { sourceFormId: formId },
  });

  return {
    ...copy.toJSON(),
    qrCodes: [qr.toJSON()],
  };
}

export async function deleteForm(businessId: string, userId: string, formId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const formObjId = parseObjectId(formId, 'formId');

  const form = await Form.findOne({ _id: formObjId, businessId: bizObjId });
  if (!form) throw Errors.notFound('Form not found');

  await runInTransaction(async (tx) => {
    const subs = await Submission.find({ formId: formObjId, businessId: bizObjId })
      .select('_id')
      .session(tx);
    const subIds = subs.map((s) => s._id);

    if (subIds.length > 0) {
      await SyncJob.deleteMany(
        { businessId: bizObjId, submissionId: { $in: subIds } },
        { session: tx },
      );
    }
    await Submission.deleteMany({ formId: formObjId, businessId: bizObjId }, { session: tx });
    await QRCode.deleteMany({ formId: formObjId, businessId: bizObjId }, { session: tx });
    await SpreadsheetConnection.deleteMany(
      { formId: formObjId, businessId: bizObjId },
      { session: tx },
    );
    await Form.deleteOne({ _id: formObjId, businessId: bizObjId }, { session: tx });
  });

  await recordAudit({
    businessId,
    userId,
    action: 'FORM_DELETED',
    resourceType: 'Form',
    resourceId: formId,
  });
}
