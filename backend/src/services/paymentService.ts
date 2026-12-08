import crypto from 'node:crypto';
import QRCodeLib from 'qrcode';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { encryptSecret, generatePublicId, generateRandomToken, sha256 } from '../utils/crypto.js';
import { createPineLabsPaymentLink, hasPineLabsCredentials } from './pineLabsService.js';
import { sanitizeText } from '../utils/sanitize.js';
import { PaymentStatus, SyncStatus } from '../types/enums.js';
import {
  Business,
  PaymentConfig,
  PaymentSubmission,
  parseObjectId,
} from '../models/index.js';
import {
  appendIdempotentModuleRow,
  createNewSpreadsheet,
  extractSpreadsheetId,
  getIntegrationStatus,
  hasCustomModuleSheetsAdapter,
  updateModuleSheetCellByUniqueId,
  validateModuleSpreadsheetAccess,
} from '../integrations/googleSheets.js';
import { recordAudit } from './auditService.js';

export const PAYMENT_SHEET_HEADERS = [
  'Customer Name',
  'Mobile Number',
  'Entry Amount',
  'Submission Date',
  'Submission Time',
  'Payment Status',
  'Entry Reference ID',
];

export function formatPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case PaymentStatus.PAID:
      return 'Paid';
    case PaymentStatus.NOT_PAID:
      return 'Not Paid';
    default:
      return 'Pending Manual Verification';
  }
}

export function buildPaymentPublicUrl(publicSlug: string, qrToken?: string): string {
  const url = new URL(`/pay/${publicSlug}`, env.APP_URL);
  if (qrToken) url.searchParams.set('t', qrToken);
  return url.toString();
}

export function buildUpiIntentUrl(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  referenceId: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: params.amount.toFixed(2).replace(/\.00$/, ''),
    cu: 'INR',
    tn: `Entry Fee ${params.referenceId}`,
  });
  return `upi://pay?${query.toString()}`;
}

function generateEntryReferenceId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ENT-${datePart}-${randPart}`;
}

function formatDateAndTime(date: Date, timezone = 'Asia/Kolkata'): { dateStr: string; timeStr: string } {
  try {
    const dateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    const timeStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
    return { dateStr, timeStr };
  } catch {
    return {
      dateStr: date.toISOString().slice(0, 10),
      timeStr: date.toISOString().slice(11, 19),
    };
  }
}

export async function getOrCreatePaymentConfig(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  let config = await PaymentConfig.findOne({ businessId: bizObjId });
  if (!config) {
    const business = await Business.findById(bizObjId).select('name');
    if (!business) throw Errors.notFound('Business not found');

    config = await PaymentConfig.create({
      businessId: bizObjId,
      publicSlug: generatePublicId(),
      enabled: false,
      businessName: business.name,
      upiPayeeName: business.name,
      entryFeeAmount: 150,
      qrToken: generateRandomToken(12),
      sheetName: 'Entry Payments',
    });
  }

  const publicUrl = buildPaymentPublicUrl(config.publicSlug, config.qrToken);
  const [svg, pngDataUrl] = await Promise.all([
    QRCodeLib.toString(publicUrl, {
      type: 'svg',
      margin: 2,
      width: 320,
      color: { dark: '#34251E', light: '#FFFFFF' },
    }),
    QRCodeLib.toDataURL(publicUrl, {
      margin: 2,
      width: 640,
      color: { dark: '#34251E', light: '#FFFFFF' },
    }),
  ]);

  return {
    ...config.toJSON(),
    publicUrl,
    svg,
    pngDataUrl,
    pineLabsConfigured: hasPineLabsCredentials(config),
    pineLabsWebhookUrl: `${env.API_URL}/api/webhooks/pinelabs/${config.publicSlug}`,
  };
}

export async function updatePaymentConfig(
  businessId: string,
  userId: string,
  input: {
    enabled?: boolean;
    businessName?: string;
    upiId?: string;
    upiPayeeName?: string;
    entryFeeAmount?: number;
    allowCustomAmount?: boolean;
    paymentMode?: 'UPI_INTENT' | 'PINELABS_PAY_BY_LINK';
    pineLabsEnvironment?: 'UAT' | 'PRODUCTION';
    pineLabsMerchantId?: string | null;
    pineLabsClientId?: string | null;
    pineLabsSecret?: string | null;
    clearPineLabsSecret?: boolean;
    pineLabsApiBaseUrl?: string | null;
    pageHeading?: string;
    pageDescription?: string;
    spreadsheetIdOrUrl?: string | null;
    spreadsheetTitle?: string | null;
    spreadsheetUrl?: string | null;
    sheetName?: string;
  },
) {
  const existing = await getOrCreatePaymentConfig(businessId);
  const bizObjId = parseObjectId(businessId, 'businessId');
  const config = await PaymentConfig.findOne({ businessId: bizObjId });
  if (!config) throw Errors.notFound('Payment configuration not found');

  const nextEnabled = input.enabled ?? config.enabled;
  const nextUpiId = input.upiId !== undefined ? input.upiId.trim() : config.upiId;
  const nextMode = input.paymentMode ?? config.paymentMode ?? 'UPI_INTENT';
  if (nextEnabled && nextMode === 'UPI_INTENT' && !nextUpiId) {
    throw Errors.badRequest('Configure a valid UPI ID before enabling the QR payment page');
  }

  if (input.enabled !== undefined) config.enabled = input.enabled;
  if (input.businessName !== undefined) config.businessName = sanitizeText(input.businessName);
  if (input.upiId !== undefined) config.upiId = input.upiId.trim();
  if (input.upiPayeeName !== undefined) config.upiPayeeName = sanitizeText(input.upiPayeeName);
  if (input.entryFeeAmount !== undefined) config.entryFeeAmount = input.entryFeeAmount;
  if (input.allowCustomAmount !== undefined) config.allowCustomAmount = input.allowCustomAmount;
  if (input.paymentMode !== undefined) config.paymentMode = input.paymentMode;
  if (input.pineLabsEnvironment !== undefined) config.pineLabsEnvironment = input.pineLabsEnvironment;
  if (input.pineLabsMerchantId !== undefined) {
    config.pineLabsMerchantId = input.pineLabsMerchantId ? input.pineLabsMerchantId.trim() : null;
  }
  if (input.pineLabsClientId !== undefined) {
    config.pineLabsClientId = input.pineLabsClientId ? input.pineLabsClientId.trim() : null;
  }
  if (input.pineLabsApiBaseUrl !== undefined) {
    config.pineLabsApiBaseUrl = input.pineLabsApiBaseUrl ? input.pineLabsApiBaseUrl.trim() : null;
  }
  if (input.clearPineLabsSecret || input.pineLabsSecret === null) {
    config.encryptedPineLabsSecret = null;
    config.pineLabsSecretHint = null;
  } else if (typeof input.pineLabsSecret === 'string' && input.pineLabsSecret.trim().length > 0) {
    const clean = input.pineLabsSecret.trim();
    config.encryptedPineLabsSecret = encryptSecret(clean);
    config.pineLabsSecretHint = clean.slice(-4);
  }
  if (input.pageHeading !== undefined) config.pageHeading = sanitizeText(input.pageHeading);
  if (input.pageDescription !== undefined) config.pageDescription = sanitizeText(input.pageDescription);

  if (input.sheetName !== undefined) {
    config.sheetName = sanitizeText(input.sheetName) || 'Entry Payments';
    config.headerSynced = false;
  }

  if (input.spreadsheetIdOrUrl !== undefined) {
    if (!input.spreadsheetIdOrUrl) {
      config.spreadsheetId = null;
      config.spreadsheetTitle = null;
      config.spreadsheetUrl = null;
      config.headerSynced = false;
    } else {
      const extractedId = extractSpreadsheetId(input.spreadsheetIdOrUrl);
      const status = await getIntegrationStatus(businessId);
      if (status.connected || hasCustomModuleSheetsAdapter()) {
        const validated = await validateModuleSpreadsheetAccess(
          businessId,
          extractedId,
          config.sheetName,
        );
        config.spreadsheetId = validated.spreadsheetId;
        config.spreadsheetTitle = sanitizeText(input.spreadsheetTitle || '') || validated.title;
        config.spreadsheetUrl = validated.url ?? input.spreadsheetUrl ?? null;
      } else {
        config.spreadsheetId = extractedId;
        config.spreadsheetTitle = input.spreadsheetTitle
          ? sanitizeText(input.spreadsheetTitle)
          : existing.spreadsheetTitle ?? 'Payment Records';
        config.spreadsheetUrl =
          input.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${extractedId}/edit`;
      }
      config.headerSynced = false;
    }
  } else if (config.spreadsheetId && input.sheetName !== undefined) {
    const status = await getIntegrationStatus(businessId);
    if (status.connected || hasCustomModuleSheetsAdapter()) {
      const validated = await validateModuleSpreadsheetAccess(
        businessId,
        config.spreadsheetId,
        config.sheetName,
      );
      if (validated.url) config.spreadsheetUrl = validated.url;
    }
  }

  await config.save();

  await recordAudit({
    businessId,
    userId,
    action: 'PAYMENT_CONFIG_UPDATED',
    resourceType: 'PaymentConfig',
    resourceId: config.id,
  });

  return getOrCreatePaymentConfig(businessId);
}

export async function regeneratePaymentQr(businessId: string, userId: string) {
  await getOrCreatePaymentConfig(businessId);
  const bizObjId = parseObjectId(businessId, 'businessId');
  await PaymentConfig.updateOne(
    { businessId: bizObjId },
    { $set: { qrToken: generateRandomToken(12) } },
  );

  await recordAudit({
    businessId,
    userId,
    action: 'PAYMENT_QR_REGENERATED',
    resourceType: 'PaymentConfig',
  });

  return getOrCreatePaymentConfig(businessId);
}

export async function getPaymentQrAsset(businessId: string, format: 'png' | 'svg') {
  const config = await getOrCreatePaymentConfig(businessId);
  if (format === 'svg') {
    return {
      contentType: 'image/svg+xml',
      data: Buffer.from(config.svg, 'utf8'),
      filename: `${config.businessName}-payment-qr.svg`,
    };
  }
  const png = await QRCodeLib.toBuffer(config.publicUrl, {
    margin: 2,
    width: 1024,
    color: { dark: '#34251E', light: '#FFFFFF' },
  });
  return {
    contentType: 'image/png',
    data: png,
    filename: `${config.businessName}-payment-qr.png`,
  };
}

export async function getPublicPaymentPage(slug: string, token?: string) {
  const config = await PaymentConfig.findOne({ publicSlug: slug });
  if (!config || !config.enabled) {
    throw Errors.notFound('This payment QR page is currently unavailable', 'PAYMENT_UNAVAILABLE');
  }
  if (token && token !== config.qrToken) {
    throw Errors.badRequest('This payment QR code is no longer active', undefined, 'QR_DISABLED');
  }

  const business = await Business.findOne({ _id: config.businessId, archivedAt: null }).select(
    'logoUrl brandColor accentColor',
  );
  if (!business) {
    throw Errors.notFound('This payment QR page is currently unavailable', 'PAYMENT_UNAVAILABLE');
  }

  return {
    publicSlug: config.publicSlug,
    businessName: config.businessName,
    entryFeeAmount: config.entryFeeAmount,
    allowCustomAmount: Boolean(config.allowCustomAmount),
    paymentMode: config.paymentMode || 'UPI_INTENT',
    pageHeading: config.pageHeading,
    pageDescription: config.pageDescription,
    logoUrl: business.logoUrl,
    brandColor: business.brandColor,
  };
}

async function syncPaymentRecordToSheet(
  submissionId: string,
  config: {
    businessId: any;
    spreadsheetId: string | null;
    sheetName: string;
    headerSynced: boolean;
    _id: any;
  },
  timezone: string,
) {
  if (!config.spreadsheetId) {
    return { syncStatus: SyncStatus.NOT_CONFIGURED, syncError: null as string | null };
  }

  const now = new Date();
  const sub = await PaymentSubmission.findOneAndUpdate(
    {
      _id: submissionId,
      $or: [{ syncLockedUntil: null }, { syncLockedUntil: { $lte: now } }],
    },
    { $set: { syncLockedUntil: new Date(now.getTime() + 30_000) } },
    { new: true },
  );
  if (!sub) {
    const exists = await PaymentSubmission.findById(submissionId).select('syncStatus');
    if (!exists) return { syncStatus: SyncStatus.FAILED, syncError: 'Record not found' };
    return { syncStatus: exists.syncStatus, syncError: null };
  }

  const { dateStr, timeStr } = formatDateAndTime(sub.submittedAt, timezone);

  try {
    await appendIdempotentModuleRow({
      businessId: config.businessId.toString(),
      spreadsheetId: config.spreadsheetId,
      sheetName: config.sheetName,
      headers: PAYMENT_SHEET_HEADERS,
      rowValues: [
        sub.customerName,
        sub.mobileNumber,
        sub.entryAmount,
        dateStr,
        timeStr,
        formatPaymentStatusLabel(sub.paymentStatus),
        sub.referenceId,
      ],
      uniqueColumnLetter: 'G',
      uniqueId: sub.referenceId,
      headerSynced: config.headerSynced,
    });

    await PaymentSubmission.updateOne(
      { _id: sub._id },
      {
        $set: {
          syncStatus: SyncStatus.SYNCED,
          syncError: null,
          lastSyncedAt: new Date(),
          syncLockedUntil: null,
        },
      },
    );
    if (!config.headerSynced) {
      await PaymentConfig.updateOne({ _id: config._id }, { $set: { headerSynced: true } });
    }
    return { syncStatus: SyncStatus.SYNCED, syncError: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Sheets synchronization failed';
    await PaymentSubmission.updateOne(
      { _id: sub._id },
      { $set: { syncStatus: SyncStatus.FAILED, syncError: msg, syncLockedUntil: null } },
    );
    return { syncStatus: SyncStatus.FAILED, syncError: msg };
  }
}

export async function submitPublicPayment(
  slug: string,
  input: {
    customerName: string;
    mobileNumber: string;
    amount?: number;
    qrToken?: string;
    idempotencyKey?: string;
    _hp_field?: string;
    ipAddress?: string;
  },
) {
  if (input._hp_field && input._hp_field.trim().length > 0) {
    throw Errors.badRequest('Submission rejected', undefined, 'BOT_DETECTED');
  }

  const config = await PaymentConfig.findOne({ publicSlug: slug });
  if (!config || !config.enabled) {
    throw Errors.badRequest(
      'Payment collection is not active for this business',
      undefined,
      'PAYMENT_UNAVAILABLE',
    );
  }
  if ((config.paymentMode || 'UPI_INTENT') === 'UPI_INTENT' && !config.upiId) {
    throw Errors.badRequest(
      'Payment collection is not active for this business',
      undefined,
      'PAYMENT_UNAVAILABLE',
    );
  }
  if (input.qrToken && input.qrToken !== config.qrToken) {
    throw Errors.badRequest('This QR code has been rotated or disabled', undefined, 'QR_DISABLED');
  }

  const business = await Business.findOne({ _id: config.businessId, archivedAt: null }).select(
    'timezone',
  );
  if (!business) {
    throw Errors.notFound('Business not found');
  }

  if (input.idempotencyKey) {
    const existing = await PaymentSubmission.findOne({
      paymentConfigId: config._id,
      idempotencyKey: input.idempotencyKey,
    });
    if (existing) {
      const upiIntentUrl = buildUpiIntentUrl({
        upiId: config.upiId,
        payeeName: config.upiPayeeName || config.businessName,
        amount: existing.entryAmount,
        referenceId: existing.referenceId,
      });
      return {
        submissionId: existing.id,
        referenceId: existing.referenceId,
        duplicate: true,
        entryAmount: existing.entryAmount,
        paymentStatus: formatPaymentStatusLabel(existing.paymentStatus),
        upiIntentUrl,
        syncStatus: existing.syncStatus,
      };
    }
  }

  const resolvedAmount =
    config.allowCustomAmount && typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount >= 1
      ? Math.round(input.amount * 100) / 100
      : config.entryFeeAmount;

  const referenceId = generateEntryReferenceId();
  const submission = await PaymentSubmission.create({
    businessId: config.businessId,
    paymentConfigId: config._id,
    referenceId,
    idempotencyKey: input.idempotencyKey ?? null,
    customerName: sanitizeText(input.customerName),
    mobileNumber: sanitizeText(input.mobileNumber),
    entryAmount: resolvedAmount,
    paymentStatus: PaymentStatus.PENDING_MANUAL_VERIFICATION,
    syncStatus: config.spreadsheetId ? SyncStatus.PENDING : SyncStatus.NOT_CONFIGURED,
    submittedIpHash: input.ipAddress ? sha256(input.ipAddress) : null,
    submittedAt: new Date(),
  });

  const syncResult = await syncPaymentRecordToSheet(
    submission.id,
    config,
    business.timezone || 'Asia/Kolkata',
  );

  let paymentRedirectUrl: string | null = null;
  if (config.paymentMode === 'PINELABS_PAY_BY_LINK' && hasPineLabsCredentials(config)) {
    const pineRes = await createPineLabsPaymentLink({
      config,
      amountInr: resolvedAmount,
      customerName: submission.customerName,
      customerPhone: submission.mobileNumber,
      referenceId,
    });
    paymentRedirectUrl = pineRes.paymentLinkUrl;
  }

  const upiIntentUrl = config.upiId
    ? buildUpiIntentUrl({
        upiId: config.upiId,
        payeeName: config.upiPayeeName || config.businessName,
        amount: resolvedAmount,
        referenceId,
      })
    : '';

  return {
    submissionId: submission.id,
    referenceId,
    duplicate: false,
    entryAmount: submission.entryAmount,
    paymentStatus: formatPaymentStatusLabel(submission.paymentStatus),
    upiIntentUrl,
    paymentRedirectUrl,
    syncStatus: syncResult.syncStatus,
  };
}

export async function listPaymentSubmissions(
  businessId: string,
  query: {
    page: number;
    pageSize: number;
    paymentStatus?: PaymentStatus;
    syncStatus?: SyncStatus;
    search?: string;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const filter: Record<string, unknown> = { businessId: bizObjId };
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.syncStatus) filter.syncStatus = query.syncStatus;
  if (query.search) {
    const rx = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ customerName: rx }, { mobileNumber: rx }, { referenceId: rx }];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    PaymentSubmission.countDocuments(filter),
    PaymentSubmission.find(filter)
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(query.pageSize),
  ]);

  return {
    items: items.map((i) => i.toJSON()),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getPaymentStats(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    totalSubmissions,
    verifiedPaidCount,
    pendingVerificationCount,
    syncedCount,
    failedSyncCount,
    todayEntries,
    collectedAgg,
  ] = await Promise.all([
    PaymentSubmission.countDocuments({ businessId: bizObjId }),
    PaymentSubmission.countDocuments({
      businessId: bizObjId,
      paymentStatus: PaymentStatus.PAID,
    }),
    PaymentSubmission.countDocuments({
      businessId: bizObjId,
      paymentStatus: PaymentStatus.PENDING_MANUAL_VERIFICATION,
    }),
    PaymentSubmission.countDocuments({
      businessId: bizObjId,
      syncStatus: SyncStatus.SYNCED,
    }),
    PaymentSubmission.countDocuments({
      businessId: bizObjId,
      syncStatus: { $in: [SyncStatus.FAILED, SyncStatus.PENDING] },
    }),
    PaymentSubmission.countDocuments({
      businessId: bizObjId,
      submittedAt: { $gte: startOfToday },
    }),
    PaymentSubmission.aggregate<{ total: number }>([
      { $match: { businessId: bizObjId, paymentStatus: PaymentStatus.PAID } },
      { $group: { _id: null, total: { $sum: '$entryAmount' } } },
    ]),
  ]);

  return {
    totalSubmissions,
    verifiedPaidCount,
    pendingVerificationCount,
    syncedCount,
    failedSyncCount,
    totalCollectedAmount: collectedAgg[0]?.total ?? 0,
    todayEntries,
  };
}

export async function updatePaymentSubmissionStatus(
  businessId: string,
  userId: string,
  submissionId: string,
  paymentStatus: PaymentStatus,
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const subObjId = parseObjectId(submissionId, 'submissionId');

  const sub = await PaymentSubmission.findOne({ _id: subObjId, businessId: bizObjId });
  if (!sub) throw Errors.notFound('Payment submission not found');

  sub.paymentStatus = paymentStatus;
  sub.verifiedAt = new Date();
  sub.verifiedByUserId = parseObjectId(userId, 'userId');
  await sub.save();

  const config = await PaymentConfig.findOne({ businessId: bizObjId });
  let sheetUpdated = false;
  if (config?.spreadsheetId) {
    try {
      sheetUpdated = await updateModuleSheetCellByUniqueId({
        businessId,
        spreadsheetId: config.spreadsheetId,
        sheetName: config.sheetName,
        uniqueColumnLetter: 'G',
        uniqueId: sub.referenceId,
        targetColumnLetter: 'F',
        newValue: formatPaymentStatusLabel(paymentStatus),
      });
    } catch {
      sheetUpdated = false;
    }
  }

  await recordAudit({
    businessId,
    userId,
    action: `PAYMENT_STATUS_${paymentStatus}`,
    resourceType: 'PaymentSubmission',
    resourceId: sub.id,
    metadata: { referenceId: sub.referenceId, sheetUpdated },
  });

  return { submission: sub.toJSON(), sheetUpdated };
}

export async function retryPaymentSync(businessId: string, submissionId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const subObjId = parseObjectId(submissionId, 'submissionId');

  const sub = await PaymentSubmission.findOne({ _id: subObjId, businessId: bizObjId });
  if (!sub) throw Errors.notFound('Payment submission not found');

  const [config, business] = await Promise.all([
    PaymentConfig.findOne({ businessId: bizObjId }),
    Business.findById(bizObjId).select('timezone'),
  ]);
  if (!config || !config.spreadsheetId) {
    throw Errors.badRequest('No Google Spreadsheet is configured for QR Payments');
  }

  return syncPaymentRecordToSheet(sub.id, config, business?.timezone || 'Asia/Kolkata');
}

export async function syncUnsyncedPaymentSubmissions(
  businessId: string,
  options?: { includeSynced?: boolean },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const [config, business] = await Promise.all([
    PaymentConfig.findOne({ businessId: bizObjId }),
    Business.findById(bizObjId).select('timezone'),
  ]);
  if (!config || !config.spreadsheetId) {
    throw Errors.badRequest('No Google Spreadsheet is configured for QR Payments');
  }

  const filter: Record<string, unknown> = { businessId: bizObjId };
  if (!options?.includeSynced) {
    filter.syncStatus = { $in: [SyncStatus.PENDING, SyncStatus.FAILED, SyncStatus.NOT_CONFIGURED] };
  }

  const pending = await PaymentSubmission.find(filter)
    .sort({ submittedAt: 1 })
    .limit(100);

  let synced = 0;
  let failed = 0;
  let lastError: string | null = null;
  const tz = business?.timezone || 'Asia/Kolkata';

  for (const sub of pending) {
    const res = await syncPaymentRecordToSheet(sub.id, config, tz);
    if (res.syncStatus === SyncStatus.SYNCED) {
      synced++;
      config.headerSynced = true;
    } else {
      failed++;
      lastError = res.syncError ?? lastError;
    }
  }

  return { totalChecked: pending.length, synced, failed, lastError };
}

export async function processPendingPaymentSyncs(limit = 20): Promise<number> {
  const now = new Date();
  const graceCutoff = new Date(now.getTime() - 15_000);
  const pending = await PaymentSubmission.find({
    $or: [
      { syncStatus: SyncStatus.FAILED },
      { syncStatus: SyncStatus.PENDING, submittedAt: { $lte: graceCutoff } },
    ],
    $and: [{ $or: [{ syncLockedUntil: null }, { syncLockedUntil: { $lte: now } }] }],
  })
    .sort({ submittedAt: 1 })
    .limit(limit);

  if (pending.length === 0) return 0;

  let synced = 0;
  for (const sub of pending) {
    const [config, business] = await Promise.all([
      PaymentConfig.findById(sub.paymentConfigId),
      Business.findById(sub.businessId).select('timezone'),
    ]);
    if (!config?.spreadsheetId) continue;
    const res = await syncPaymentRecordToSheet(sub.id, config, business?.timezone || 'Asia/Kolkata');
    if (res.syncStatus === SyncStatus.SYNCED) synced++;
  }
  return synced;
}

export async function createPaymentSpreadsheet(
  businessId: string,
  userId: string,
  title?: string,
) {
  const existing = await getOrCreatePaymentConfig(businessId);
  const targetTitle =
    sanitizeText(title || '') || `${existing.businessName} — QR Payments`;
  const targetTab = existing.sheetName || 'Entry Payments';

  const created = await createNewSpreadsheet(businessId, targetTitle, targetTab);
  const bizObjId = parseObjectId(businessId, 'businessId');
  await PaymentConfig.updateOne(
    { businessId: bizObjId },
    {
      $set: {
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        spreadsheetUrl: created.url,
        sheetName: created.sheetName,
        headerSynced: false,
      },
    },
  );

  await recordAudit({
    businessId,
    userId,
    action: 'PAYMENT_SPREADSHEET_CREATED',
    resourceType: 'PaymentConfig',
    metadata: { spreadsheetId: created.spreadsheetId },
  });

  await syncUnsyncedPaymentSubmissions(businessId, { includeSynced: true }).catch(() => undefined);
  return { config: await getOrCreatePaymentConfig(businessId), created };
}

export async function handlePineLabsWebhook(slug: string, payload: Record<string, any>) {
  const config = await PaymentConfig.findOne({ publicSlug: slug });
  if (!config) {
    return { updated: false, reason: 'Unknown payment slug' };
  }

  const ref =
    payload?.data?.merchant_payment_link_reference ||
    payload?.data?.merchant_order_reference ||
    payload?.merchant_payment_link_reference ||
    payload?.merchant_order_reference ||
    payload?.referenceId;

  const rawStatus = String(
    payload?.data?.status || payload?.status || payload?.event_type || '',
  ).toUpperCase();

  if (!ref) {
    return { updated: false, reason: 'Missing merchant reference' };
  }

  const isPaid =
    rawStatus.includes('PROCESSED') ||
    rawStatus.includes('PAID') ||
    rawStatus.includes('CAPTURED') ||
    rawStatus.includes('SUCCESS');

  if (!isPaid) {
    return { updated: false, status: rawStatus };
  }

  const submission = await PaymentSubmission.findOne({
    paymentConfigId: config._id,
    referenceId: String(ref),
  });
  if (!submission) {
    return { updated: false, reason: 'Submission not found' };
  }

  submission.paymentStatus = PaymentStatus.PAID;
  submission.verifiedAt = new Date();
  await submission.save();

  if (config.spreadsheetId) {
    await updateModuleSheetCellByUniqueId({
      businessId: String(config.businessId),
      spreadsheetId: config.spreadsheetId,
      sheetName: config.sheetName,
      uniqueColumnLetter: 'G',
      uniqueId: submission.referenceId,
      targetColumnLetter: 'F',
      newValue: 'Paid',
    }).catch(() => undefined);
  }

  return { updated: true, referenceId: submission.referenceId, paymentStatus: 'Paid' };
}
