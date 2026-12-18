import crypto from 'node:crypto';
import QRCodeLib from 'qrcode';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Errors } from '../utils/errors.js';
import { decryptSecret, encryptSecret, generatePublicId, generateRandomToken } from '../utils/crypto.js';
import { sanitizeText } from '../utils/sanitize.js';
import { SyncStatus } from '../types/enums.js';
import {
  Business,
  BusinessLocation,
  CustomerLog,
  ExternalApiLog,
  ScheduledWhatsAppReply,
  WhatsAppConfig,
  WhatsAppLead,
  parseObjectId,
} from '../models/index.js';
import { emitToBusiness } from '../realtime/socketServer.js';
import {
  appendIdempotentModuleRow,
  createNewSpreadsheet,
  extractSpreadsheetId,
  getIntegrationStatus,
  hasCustomModuleSheetsAdapter,
  validateModuleSpreadsheetAccess,
} from '../integrations/googleSheets.js';
import { recordAudit } from './auditService.js';
import {
  appendMessageToCustomerLog,
  triggerPostCaptureAutomation,
} from './receptionAutomationService.js';

const burstRateTracker = new Map<string, number[]>();

function isSenderBurstLimited(businessId: string, fromId: string): boolean {
  const key = `${businessId}:${fromId}`;
  const now = Date.now();
  const recent = (burstRateTracker.get(key) ?? []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 3) {
    burstRateTracker.set(key, recent);
    return true;
  }
  recent.push(now);
  burstRateTracker.set(key, recent);
  return false;
}

function getStartOfDayInTimezone(timezone = 'Asia/Kolkata'): Date {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      // Approximate start-of-day in UTC for IST (+05:30) or fallback
      const localMidnight = new Date(`${y}-${m}-${d}T00:00:00+05:30`);
      if (!Number.isNaN(localMidnight.getTime())) return localMidnight;
    }
  } catch {
    // Fallback below
  }
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export const WHATSAPP_SHEET_HEADERS = [
  'Customer Name',
  'WhatsApp Number / WhatsApp ID',
  'Incoming Message',
  'Message Date',
  'Message Time',
  'Message ID',
  'Lead Source',
];

const WHITELISTED_TEST_PHONES = new Set(['6204635073']);

function isWhitelistedTester(phoneOrWaId: string): boolean {
  const digits = String(phoneOrWaId || '').replace(/\D/g, '');
  if (!digits) return false;
  for (const testNum of WHITELISTED_TEST_PHONES) {
    if (digits === testNum || digits.endsWith(testNum)) {
      return true;
    }
  }
  return false;
}

export function normalizeDigitsForWaMe(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function buildWaMeUrl(whatsappNumber: string, defaultMessage: string): string {
  const digits = normalizeDigitsForWaMe(whatsappNumber);
  if (!digits) return '';
  const url = new URL(`https://wa.me/${digits}`);
  if (defaultMessage.trim()) {
    url.searchParams.set('text', defaultMessage.trim());
  }
  return url.toString();
}

export function buildWhatsAppPublicUrl(publicSlug: string, qrToken?: string): string {
  const url = new URL(`/wa/${publicSlug}`, env.APP_URL);
  if (qrToken) url.searchParams.set('t', qrToken);
  return url.toString();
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

export async function getOrCreateWhatsAppConfig(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  let config = await WhatsAppConfig.findOne({ businessId: bizObjId });
  if (!config) {
    const business = await Business.findById(bizObjId).select('name');
    if (!business) throw Errors.notFound('Business not found');

    config = await WhatsAppConfig.create({
      businessId: bizObjId,
      publicSlug: generatePublicId(),
      enabled: false,
      businessName: business.name,
      qrToken: generateRandomToken(12),
      webhookVerifyToken: generateRandomToken(16),
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || null,
      wabaId: env.WHATSAPP_WABA_ID || null,
      sheetName: 'WhatsApp Leads',
    });
  } else if (!config.webhookVerifyToken) {
    config.webhookVerifyToken = generateRandomToken(16);
    await config.save();
  }

  const publicUrl = buildWhatsAppPublicUrl(config.publicSlug, config.qrToken);
  const waMeUrl = buildWaMeUrl(config.whatsappNumber, config.defaultMessage);
  const qrTargetUrl = waMeUrl || publicUrl;

  const [svg, pngDataUrl] = await Promise.all([
    QRCodeLib.toString(qrTargetUrl, {
      type: 'svg',
      margin: 2,
      width: 320,
      color: { dark: '#34251E', light: '#FFFFFF' },
    }),
    QRCodeLib.toDataURL(qrTargetUrl, {
      margin: 2,
      width: 640,
      color: { dark: '#34251E', light: '#FFFFFF' },
    }),
  ]);

  const recentScheduled = await ScheduledWhatsAppReply.find({
    businessId: config.businessId,
  })
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  const scheduledStepStatuses: Record<
    number,
    {
      status: string;
      deliveryStatus?: string | null;
      error?: string | null;
      customerName?: string;
      toPhone?: string;
      sendAt?: string;
      sentAt?: string | null;
    }
  > = {};

  for (const job of recentScheduled) {
    const idx = typeof job.stepIndex === 'number' ? job.stepIndex : 0;
    if (!scheduledStepStatuses[idx]) {
      scheduledStepStatuses[idx] = {
        status: job.status,
        deliveryStatus: job.deliveryStatus ?? job.status,
        error: job.error ?? null,
        customerName: job.customerName,
        toPhone: job.toPhone,
        sendAt: job.sendAt ? new Date(job.sendAt).toISOString() : undefined,
        sentAt: job.sentAt ? new Date(job.sentAt).toISOString() : null,
      };
    }
  }

  return {
    ...config.toJSON(),
    publicUrl,
    waMeUrl,
    qrTargetUrl,
    svg,
    pngDataUrl,
    webhookUrl: `${env.API_URL}/api/webhooks/whatsapp/${config.publicSlug}`,
    sharedWebhookUrl: `${env.API_URL}/api/webhooks/whatsapp`,
    webhookVerifyToken: config.webhookVerifyToken,
    scheduledStepStatuses,
    cloudIntegration: {
      provider: config.provider || 'META',
      dotpeWabaNumber: config.dotpeWabaNumber ?? null,
      dotpeApiKeyConfigured: Boolean(config.encryptedDotpeApiKey),
      dotpeApiKeyHint: config.dotpeApiKeyHint ?? null,
      webhookVerifyTokenConfigured: Boolean(config.webhookVerifyToken || env.whatsappWebhookConfigured),
      appSecretConfigured: Boolean(config.encryptedAppSecret),
      appSecretHint: config.appSecretHint ?? null,
      accessTokenConfigured: Boolean(config.encryptedAccessToken),
      accessTokenHint: config.accessTokenHint ?? null,
      phoneNumberIdConfigured: Boolean(config.phoneNumberId),
      defaultPhoneNumberIdConfigured: Boolean(config.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID),
    },
  };
}

export async function updateWhatsAppConfig(
  businessId: string,
  userId: string,
  input: {
    enabled?: boolean;
    businessName?: string;
    whatsappNumber?: string;
    defaultMessage?: string;
    autoReplyEnabled?: boolean;
    autoReplyMessage?: string;
    autoReplyImageUrl?: string | null;
    autoReplyButtonText?: string;
    autoReplySequence?: Array<{
      delayValue: number;
      delayUnit: 'MINUTES' | 'HOURS';
      message: string;
      includeOfferLink: boolean;
    }>;
    autoReplyCustomUrl?: string | null;
    webhookVerifyToken?: string;
    phoneNumberId?: string | null;
    wabaId?: string | null;
    provider?: 'META' | 'DOTPE';
    dotpeWabaNumber?: string | null;
    dotpeApiKey?: string | null;
    clearDotpeApiKey?: boolean;
    dotpeUseTemplate?: boolean;
    dotpeTemplateName?: string | null;
    dotpeTemplateLanguage?: string | null;
    dotpeTemplateHeaderParam?: string | null;
    dotpeTemplateBodyParams?: string[];
    appSecret?: string | null;
    accessToken?: string | null;
    clearAppSecret?: boolean;
    clearAccessToken?: boolean;
    spreadsheetIdOrUrl?: string | null;
    spreadsheetTitle?: string | null;
    spreadsheetUrl?: string | null;
    sheetName?: string;
  },
) {
  const existing = await getOrCreateWhatsAppConfig(businessId);
  const bizObjId = parseObjectId(businessId, 'businessId');
  const config = await WhatsAppConfig.findOne({ businessId: bizObjId });
  if (!config) throw Errors.notFound('WhatsApp configuration not found');

  const nextEnabled = input.enabled ?? config.enabled;
  const nextNumber =
    input.whatsappNumber !== undefined ? input.whatsappNumber.trim() : config.whatsappNumber;
  if (nextEnabled && !normalizeDigitsForWaMe(nextNumber)) {
    throw Errors.badRequest('Configure a valid WhatsApp business number before enabling');
  }

  if (input.enabled !== undefined) config.enabled = input.enabled;
  if (input.businessName !== undefined) config.businessName = sanitizeText(input.businessName);
  if (input.whatsappNumber !== undefined) config.whatsappNumber = input.whatsappNumber.trim();
  if (input.defaultMessage !== undefined) config.defaultMessage = sanitizeText(input.defaultMessage);
  if (input.autoReplyEnabled !== undefined) config.autoReplyEnabled = input.autoReplyEnabled;
  if (input.autoReplyMessage !== undefined) {
    config.autoReplyMessage = sanitizeText(input.autoReplyMessage);
  }
  if (input.autoReplyImageUrl !== undefined) {
    config.autoReplyImageUrl = input.autoReplyImageUrl ? input.autoReplyImageUrl.trim() : null;
  }
  if (input.autoReplyButtonText !== undefined) {
    config.autoReplyButtonText = sanitizeText(input.autoReplyButtonText).slice(0, 20) || 'Pay Now';
  }
  if (input.autoReplySequence !== undefined) {
    config.autoReplySequence = input.autoReplySequence.map((step) => ({
      delayValue: Math.max(1, Math.min(1440, Number(step.delayValue) || 5)),
      delayUnit: step.delayUnit === 'HOURS' ? 'HOURS' : 'MINUTES',
      message: sanitizeText(step.message),
      includeOfferLink: Boolean(step.includeOfferLink),
    }));
  }
  if (input.autoReplyCustomUrl !== undefined) {
    config.autoReplyCustomUrl = input.autoReplyCustomUrl ? input.autoReplyCustomUrl.trim() : null;
  }
  if (input.webhookVerifyToken !== undefined) {
    config.webhookVerifyToken = sanitizeText(input.webhookVerifyToken);
  }
  if (input.provider !== undefined) {
    config.provider = input.provider;
  }
  if (input.dotpeWabaNumber !== undefined) {
    const digits = input.dotpeWabaNumber ? input.dotpeWabaNumber.replace(/\D/g, '') : '';
    config.dotpeWabaNumber = digits
      ? digits.length === 10
        ? `91${digits}`
        : digits
      : null;
  }
  if (input.clearDotpeApiKey || input.dotpeApiKey === null) {
    config.encryptedDotpeApiKey = null;
    config.dotpeApiKeyHint = null;
  } else if (typeof input.dotpeApiKey === 'string' && input.dotpeApiKey.trim().length > 0) {
    const cleanKey = input.dotpeApiKey.trim();
    config.encryptedDotpeApiKey = encryptSecret(cleanKey);
    config.dotpeApiKeyHint = cleanKey.slice(-4);
  }
  if (input.dotpeUseTemplate !== undefined) {
    config.dotpeUseTemplate = Boolean(input.dotpeUseTemplate);
  }
  if (input.dotpeTemplateName !== undefined) {
    config.dotpeTemplateName = input.dotpeTemplateName ? input.dotpeTemplateName.trim() : null;
  }
  if (input.dotpeTemplateLanguage !== undefined) {
    config.dotpeTemplateLanguage = input.dotpeTemplateLanguage
      ? input.dotpeTemplateLanguage.trim()
      : null;
  }
  if (input.dotpeTemplateHeaderParam !== undefined) {
    config.dotpeTemplateHeaderParam = input.dotpeTemplateHeaderParam
      ? input.dotpeTemplateHeaderParam.trim()
      : null;
  }
  if (input.dotpeTemplateBodyParams !== undefined) {
    config.dotpeTemplateBodyParams = Array.isArray(input.dotpeTemplateBodyParams)
      ? input.dotpeTemplateBodyParams.map((s) => String(s ?? '').trim())
      : [];
  }
  if (input.phoneNumberId !== undefined) {
    config.phoneNumberId = input.phoneNumberId ? input.phoneNumberId.trim() : null;
  }
  if (input.wabaId !== undefined) {
    config.wabaId = input.wabaId ? input.wabaId.trim() : null;
  }
  if (input.clearAppSecret || input.appSecret === null) {
    config.encryptedAppSecret = null;
    config.appSecretHint = null;
  } else if (typeof input.appSecret === 'string' && input.appSecret.trim().length > 0) {
    const cleanSecret = input.appSecret.trim();
    config.encryptedAppSecret = encryptSecret(cleanSecret);
    config.appSecretHint = cleanSecret.slice(-4);
  }
  if (input.clearAccessToken || input.accessToken === null) {
    config.encryptedAccessToken = null;
    config.accessTokenHint = null;
  } else if (typeof input.accessToken === 'string' && input.accessToken.trim().length > 0) {
    const cleanToken = input.accessToken.trim();
    config.encryptedAccessToken = encryptSecret(cleanToken);
    config.accessTokenHint = cleanToken.slice(-4);
  }

  if (input.sheetName !== undefined) {
    config.sheetName = sanitizeText(input.sheetName) || 'WhatsApp Leads';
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
          : existing.spreadsheetTitle ?? 'WhatsApp Leads';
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
    action: 'WHATSAPP_CONFIG_UPDATED',
    resourceType: 'WhatsAppConfig',
    resourceId: config.id,
  });

  return getOrCreateWhatsAppConfig(businessId);
}

export async function regenerateWhatsAppQr(businessId: string, userId: string) {
  await getOrCreateWhatsAppConfig(businessId);
  const bizObjId = parseObjectId(businessId, 'businessId');
  await WhatsAppConfig.updateOne(
    { businessId: bizObjId },
    { $set: { qrToken: generateRandomToken(12) } },
  );

  await recordAudit({
    businessId,
    userId,
    action: 'WHATSAPP_QR_REGENERATED',
    resourceType: 'WhatsAppConfig',
  });

  return getOrCreateWhatsAppConfig(businessId);
}

export async function getWhatsAppQrAsset(businessId: string, format: 'png' | 'svg') {
  const config = await getOrCreateWhatsAppConfig(businessId);
  if (format === 'svg') {
    return {
      contentType: 'image/svg+xml',
      data: Buffer.from(config.svg, 'utf8'),
      filename: `${config.businessName}-whatsapp-qr.svg`,
    };
  }
  const png = await QRCodeLib.toBuffer(config.qrTargetUrl || config.publicUrl, {
    margin: 2,
    width: 1024,
    color: { dark: '#34251E', light: '#FFFFFF' },
  });
  return {
    contentType: 'image/png',
    data: png,
    filename: `${config.businessName}-whatsapp-qr.png`,
  };
}

export async function getPublicWhatsAppRedirect(slug: string, token?: string) {
  const config = await WhatsAppConfig.findOne({ publicSlug: slug });
  if (!config || !config.enabled || !normalizeDigitsForWaMe(config.whatsappNumber)) {
    throw Errors.notFound('This WhatsApp QR link is currently unavailable', 'WHATSAPP_UNAVAILABLE');
  }
  if (token && token !== config.qrToken) {
    throw Errors.badRequest('This WhatsApp QR code is no longer active', undefined, 'QR_DISABLED');
  }

  const business = await Business.findOne({ _id: config.businessId, archivedAt: null }).select(
    'logoUrl brandColor',
  );
  if (!business) {
    throw Errors.notFound('This WhatsApp QR link is currently unavailable', 'WHATSAPP_UNAVAILABLE');
  }

  return {
    publicSlug: config.publicSlug,
    businessName: config.businessName,
    defaultMessage: config.defaultMessage,
    waMeUrl: buildWaMeUrl(config.whatsappNumber, config.defaultMessage),
    logoUrl: business.logoUrl,
    brandColor: business.brandColor,
  };
}

async function syncWhatsAppLeadToSheet(
  leadId: string,
  config: {
    _id: any;
    businessId: any;
    spreadsheetId: string | null;
    sheetName: string;
    headerSynced: boolean;
  },
  timezone: string,
) {
  if (!config.spreadsheetId) {
    return { syncStatus: SyncStatus.NOT_CONFIGURED, syncError: null as string | null };
  }

  const now = new Date();
  const lead = await WhatsAppLead.findOneAndUpdate(
    {
      _id: leadId,
      $or: [{ syncLockedUntil: null }, { syncLockedUntil: { $lte: now } }],
    },
    { $set: { syncLockedUntil: new Date(now.getTime() + 30_000) } },
    { new: true },
  );
  if (!lead) {
    const exists = await WhatsAppLead.findById(leadId).select('syncStatus');
    if (!exists) return { syncStatus: SyncStatus.FAILED, syncError: 'Lead not found' };
    return { syncStatus: exists.syncStatus, syncError: null };
  }

  const { dateStr, timeStr } = formatDateAndTime(lead.messageTimestamp, timezone);

  try {
    await appendIdempotentModuleRow({
      businessId: config.businessId.toString(),
      spreadsheetId: config.spreadsheetId,
      sheetName: config.sheetName,
      headers: WHATSAPP_SHEET_HEADERS,
      rowValues: [
        lead.customerName || 'Unknown',
        lead.phoneNumber || lead.whatsappId,
        lead.incomingMessage,
        dateStr,
        timeStr,
        lead.messageId,
        lead.leadSource,
      ],
      uniqueColumnLetter: 'F',
      uniqueId: lead.messageId,
      headerSynced: config.headerSynced,
    });

    await WhatsAppLead.updateOne(
      { _id: lead._id },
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
      await WhatsAppConfig.updateOne({ _id: config._id }, { $set: { headerSynced: true } });
    }
    return { syncStatus: SyncStatus.SYNCED, syncError: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Sheets synchronization failed';
    await WhatsAppLead.updateOne(
      { _id: lead._id },
      { $set: { syncStatus: SyncStatus.FAILED, syncError: msg, syncLockedUntil: null } },
    );
    return { syncStatus: SyncStatus.FAILED, syncError: msg };
  }
}

function timingSafeStringMatch(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function verifyWebhookSubscription(params: {
  slug?: string;
  mode?: string;
  token?: string;
}): Promise<boolean> {
  if (params.mode !== 'subscribe' || !params.token) {
    return false;
  }

  if (params.slug) {
    const config = await WhatsAppConfig.findOne({ publicSlug: params.slug }).select(
      'webhookVerifyToken',
    );
    if (!config) return false;
    const expected = config.webhookVerifyToken || env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '';
    return expected ? timingSafeStringMatch(params.token, expected) : false;
  }

  if (
    env.WHATSAPP_WEBHOOK_VERIFY_TOKEN &&
    timingSafeStringMatch(params.token, env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
  ) {
    return true;
  }

  const tenantTokens = await WhatsAppConfig.find({
    webhookVerifyToken: { $ne: null },
  }).select('webhookVerifyToken');

  return tenantTokens.some(
    (c) => Boolean(c.webhookVerifyToken) && timingSafeStringMatch(params.token!, c.webhookVerifyToken!),
  );
}

export function verifyWhatsAppSignature(
  rawBody: Buffer,
  signatureHeader?: string,
  secretOverride?: string | null,
): boolean {
  const secret = secretOverride || env.WHATSAPP_APP_SECRET;
  if (!secret) {
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const receivedHex = signatureHeader.slice(7).trim();
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const a = Buffer.from(receivedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function resolveWebhookSignatureSecret(
  slug: string | undefined,
  payload: Record<string, any>,
): Promise<{ secret: string | null; scopedConfig: any | null }> {
  let config: any = null;
  if (slug) {
    config = await WhatsAppConfig.findOne({ publicSlug: slug });
  } else if (Array.isArray(payload?.entry)) {
    for (const entry of payload.entry) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const pid = change?.value?.metadata?.phone_number_id
          ? String(change.value.metadata.phone_number_id)
          : '';
        if (pid) {
          config = await WhatsAppConfig.findOne({ phoneNumberId: pid, enabled: true });
          if (config) break;
        }
      }
      if (config) break;
    }
  }

  let decryptedTenantSecret: string | null = null;
  if (config?.encryptedAppSecret) {
    try {
      decryptedTenantSecret = decryptSecret(config.encryptedAppSecret);
    } catch {
      decryptedTenantSecret = null;
    }
  }

  return {
    secret: slug ? decryptedTenantSecret : decryptedTenantSecret || env.WHATSAPP_APP_SECRET || null,
    scopedConfig: slug ? config : null,
  };
}

function extractIncomingText(msg: Record<string, any>): string {
  if (msg.text?.body) return sanitizeText(String(msg.text.body));
  if (msg.button?.text) return sanitizeText(String(msg.button.text));
  if (msg.interactive?.button_reply?.title) {
    return sanitizeText(String(msg.interactive.button_reply.title));
  }
  if (msg.interactive?.list_reply?.title) {
    return sanitizeText(String(msg.interactive.list_reply.title));
  }
  const mediaCaption =
    msg.image?.caption || msg.document?.caption || msg.video?.caption || '';
  if (mediaCaption) return sanitizeText(String(mediaCaption));
  return `[${String(msg.type || 'message')} received]`;
}

function appendCustomerPrefill(rawUrl: string, customerName: string, formattedPhone: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (customerName && customerName !== 'Unknown' && !parsed.searchParams.has('name')) {
      parsed.searchParams.set('name', customerName);
    }
    if (formattedPhone && !parsed.searchParams.has('phone')) {
      parsed.searchParams.set('phone', formattedPhone);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

async function sendDotPeFreeFormMessage(params: {
  wabaNumber: string;
  apiKey: string;
  toPhone: string;
  bodyText: string;
  imageUrl?: string | null;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const rawWaba = params.wabaNumber.replace(/\D/g, '');
  const wabaNumber = rawWaba.length === 10 ? `91${rawWaba}` : rawWaba;
  const rawRecipient = params.toPhone.replace(/\D/g, '');
  const recipient = rawRecipient.length === 10 ? `91${rawRecipient}` : rawRecipient;
  let cleanImage = params.imageUrl && /^https?:\/\//i.test(params.imageUrl.trim())
    ? params.imageUrl.trim()
    : '';

  if (cleanImage) {
    try {
      const probe = await fetch(cleanImage, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
      if (!probe.ok) {
        logger.warn({ cleanImage, status: probe.status }, 'Greeting image URL unreachable; falling back to text-only greeting');
        cleanImage = '';
      }
    } catch {
      logger.warn({ cleanImage }, 'Greeting image URL timed out; falling back to text-only greeting');
      cleanImage = '';
    }
  }

  const payload = cleanImage
    ? {
        wabaNumber,
        recipient,
        source: 'hotmag',
        clientRefId: `hm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'image',
        image: {
          link: cleanImage,
          caption: params.bodyText,
        },
      }
    : {
        wabaNumber,
        recipient,
        source: 'hotmag',
        clientRefId: `hm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'text',
        text: {
          preview_url: true,
          body: params.bodyText,
        },
      };

  try {
    const res = await fetch('https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send/free-form', {
      method: 'POST',
      headers: {
        'Dotpe-Api-Key': params.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      status?: boolean;
      jobId?: number | string;
      message?: string;
      error?: string;
    };

    if (!res.ok || data.status === false) {
      return {
        sent: false,
        error: `DotPe HTTP ${res.status}: ${data.error || data.message || 'Send failed'}`,
      };
    }

    return {
      sent: true,
      messageId: data.jobId ? `dotpe-${data.jobId}` : undefined,
    };
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Network error calling DotPe API' };
  }
}

export async function listDotPeApprovedTemplates(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const config = await WhatsAppConfig.findOne({ businessId: bizObjId });
  if (!config || !config.encryptedDotpeApiKey) {
    throw Errors.badRequest('Save your DotPe API Key first to fetch approved templates.');
  }
  const apiKey = decryptSecret(config.encryptedDotpeApiKey);
  const res = await fetch(
    'https://api.dotpe.in/api/comm/public/enterprise/v1/templates?status=APPROVED',
    {
      method: 'GET',
      headers: {
        'Dotpe-Api-Key': apiKey,
      },
    },
  );
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || data.status === false) {
    throw Errors.badRequest(
      data?.error || data?.message || `DotPe template fetch failed (HTTP ${res.status})`,
    );
  }
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows.map((t: any) => ({
    eventId: t.eventId ?? null,
    templateName: String(t.templateName || ''),
    templateStatus: String(t.templateStatus || 'APPROVED'),
    language: String(t.language || 'en'),
    templateCategory: String(t.templateCategory || ''),
    sampleText: String(t.sampleText || ''),
    components: t.components || {},
  }));
}

async function sendDotPeTemplateMessage(params: {
  wabaNumber: string;
  apiKey: string;
  toPhone: string;
  templateName: string;
  language: string;
  headerParam?: string | null;
  bodyParams?: string[];
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  try {
    const templateParams: Record<string, unknown> = {};
    if (params.headerParam && params.headerParam.trim()) {
      templateParams.header = params.headerParam.trim();
    }
    if (params.bodyParams && params.bodyParams.length > 0) {
      templateParams.body = params.bodyParams;
    }

    const payload: Record<string, unknown> = {
      template: {
        name: params.templateName,
        language: params.language || 'en',
      },
      source: 'hotmag',
      wabaNumber: params.wabaNumber,
      recipients: [params.toPhone],
    };
    if (Object.keys(templateParams).length > 0) {
      payload.params = templateParams;
    }

    const res = await fetch('https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send', {
      method: 'POST',
      headers: {
        'Dotpe-Api-Key': params.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok || data.status === false) {
      return {
        sent: false,
        error: `DotPe HTTP ${res.status}: ${data.error || data.message || 'Template send failed'}`,
      };
    }
    return {
      sent: true,
      messageId: data.jobId ? `dotpe-${data.jobId}` : undefined,
    };
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Network error calling DotPe template API' };
  }
}

async function sendWhatsAppAutoReply(params: {
  config: any;
  toWaId: string;
  customerName: string;
  formattedPhone: string;
  landingPageUrl?: string;
  couponCode?: string;
  offerTitle?: string;
}) {
  const { config, toWaId, customerName, couponCode, offerTitle } = params;

  const { dateStr } = formatDateAndTime(new Date());
  const rawTpl =
    config.autoReplyMessage &&
    String(config.autoReplyMessage).trim() &&
    !String(config.autoReplyMessage).includes('Tap Pay Now')
      ? String(config.autoReplyMessage).trim()
      : `Welcome to ${config.businessName || 'Motel Divine International'}, {name}! Date: {date}. Your coupon code is {coupon}.`;

  let bodyText = rawTpl
    .replace(/\{name\}/gi, customerName || 'Guest')
    .replace(/\{date\}/gi, dateStr)
    .replace(/\{coupon\}/gi, couponCode || 'WELCOME')
    .replace(/\{offer\}/gi, offerTitle || 'Special Offer');

  if (couponCode && !/\{coupon\}/i.test(rawTpl)) {
    bodyText = `${bodyText}\nDate: ${dateStr}\nCoupon Code: ${couponCode}`;
  }

  const recipientDigits = toWaId.replace(/\D/g, '');

  const imageUrl =
    config.autoReplyImageUrl && /^https?:\/\//i.test(String(config.autoReplyImageUrl).trim())
      ? String(config.autoReplyImageUrl).trim()
      : null;

  if (config.provider === 'DOTPE') {
    const dotpeWaba = config.dotpeWabaNumber || config.whatsappNumber?.replace(/\D/g, '') || '';
    const dotpeKey = config.encryptedDotpeApiKey ? decryptSecret(config.encryptedDotpeApiKey) : '';
    if (!dotpeWaba || !dotpeKey) return;

    const resolveVars = (raw: string) =>
      String(raw || '')
        .replace(/\{name\}/gi, customerName || 'Guest')
        .replace(/\{date\}/gi, dateStr)
        .replace(/\{coupon\}/gi, couponCode || 'WELCOME')
        .replace(/\{offer\}/gi, offerTitle || 'Special Offer');

    let dotpeRes: { sent: boolean; messageId?: string; error?: string };
    if (config.dotpeUseTemplate && config.dotpeTemplateName) {
      const headerParam = config.dotpeTemplateHeaderParam
        ? resolveVars(config.dotpeTemplateHeaderParam)
        : null;
      const bodyParams = Array.isArray(config.dotpeTemplateBodyParams)
        ? config.dotpeTemplateBodyParams.map((p: string) => resolveVars(p))
        : [];
      dotpeRes = await sendDotPeTemplateMessage({
        wabaNumber: dotpeWaba,
        apiKey: dotpeKey,
        toPhone: recipientDigits,
        templateName: config.dotpeTemplateName,
        language: config.dotpeTemplateLanguage || 'en',
        headerParam,
        bodyParams,
      });
    } else {
      dotpeRes = await sendDotPeFreeFormMessage({
        wabaNumber: dotpeWaba,
        apiKey: dotpeKey,
        toPhone: recipientDigits,
        bodyText,
        imageUrl,
      });
    }
    await WhatsAppConfig.updateOne(
      { _id: config._id },
      {
        $set: {
          lastAutoReplyStatus: dotpeRes.sent ? 'SENT' : 'FAILED',
          lastAutoReplyError: dotpeRes.sent ? null : dotpeRes.error || 'DotPe send failed',
          lastAutoReplyAt: new Date(),
        },
      },
    ).catch(() => undefined);
    return;
  }

  const phoneNumberId = config.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = config.encryptedAccessToken
    ? decryptSecret(config.encryptedAccessToken)
    : env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    logger.warn(
      { businessId: String(config.businessId) },
      'WhatsApp auto-reply skipped: missing Phone Number ID or Access Token',
    );
    return;
  }

  const messagePayload = imageUrl
    ? {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'image',
        image: { link: imageUrl, caption: bodyText },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'text',
        text: { body: bodyText },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messagePayload),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      logger.warn(
        { status: res.status, errBody, businessId: String(config.businessId) },
        'WhatsApp auto-reply Meta Graph API returned non-OK status',
      );
      await WhatsAppConfig.updateOne(
        { _id: config._id },
        {
          $set: {
            lastAutoReplyStatus: 'FAILED',
            lastAutoReplyError: `HTTP ${res.status}: ${errBody.slice(0, 300)}`,
            lastAutoReplyAt: new Date(),
          },
        },
      ).catch(() => undefined);
    } else {
      await WhatsAppConfig.updateOne(
        { _id: config._id },
        {
          $set: {
            lastAutoReplyStatus: 'SENT',
            lastAutoReplyError: null,
            lastAutoReplyAt: new Date(),
          },
        },
      ).catch(() => undefined);
    }
  } catch (err: any) {
    logger.warn({ err, businessId: String(config.businessId) }, 'WhatsApp auto-reply failed');
    await WhatsAppConfig.updateOne(
      { _id: config._id },
      {
        $set: {
          lastAutoReplyStatus: 'FAILED',
          lastAutoReplyError: err?.message ? String(err.message).slice(0, 300) : 'Network error',
          lastAutoReplyAt: new Date(),
        },
      },
    ).catch(() => undefined);
  }
}

export async function processWhatsAppWebhookPayload(
  payload: Record<string, any>,
  options?: { scopedConfig?: any | null },
) {
  // Handle DotPe DLR delivery status events and record delivered/failed status
  if (payload?.status?.jobid && payload?.metadata) {
    const dlr = payload.status;
    const rawStatus = String(dlr.status || '').toUpperCase();
    const mappedStatus = rawStatus === 'FAILED' ? 'FAILED' : rawStatus || 'SENT';
    const dlrError = dlr.errors ? JSON.stringify(dlr.errors).slice(0, 300) : null;
    const jobIdStr = `dotpe-${dlr.jobid}`;

    await ScheduledWhatsAppReply.updateMany(
      { externalJobId: jobIdStr },
      {
        $set: {
          deliveryStatus: mappedStatus,
          ...(mappedStatus === 'FAILED' ? { status: 'FAILED', error: dlrError || 'Delivery failed' } : {}),
        },
      },
    ).catch(() => undefined);

    const wabaPhone = payload.metadata.wabaDisplayPhone
      ? String(payload.metadata.wabaDisplayPhone).replace(/\D/g, '')
      : '';
    const cfgFilter = options?.scopedConfig
      ? { _id: options.scopedConfig._id }
      : wabaPhone
        ? { provider: 'DOTPE', dotpeWabaNumber: wabaPhone }
        : null;

    if (cfgFilter) {
      await WhatsAppConfig.updateOne(cfgFilter, {
        $set: {
          lastAutoReplyStatus: mappedStatus,
          lastAutoReplyError:
            mappedStatus === 'FAILED'
              ? dlrError || `Delivery failed for ${dlr.recipient || 'recipient'}`
              : null,
          lastAutoReplyAt: new Date(),
        },
      }).catch(() => undefined);
    }

    return { processed: 0, duplicates: 0, ignored: 1 };
  }

  // Normalize DotPe inbound_messages webhook payload into the shared Meta-compatible structure
  let normalizedPayload = payload;
  let dotpeDisplayPhone = '';
  if (payload?.object !== 'whatsapp_business_account' && payload?.message?.from) {
    const dpMsg = payload.message;
    const dpMeta = payload.metadata || {};
    dotpeDisplayPhone = dpMeta.wabaDisplayPhone ? String(dpMeta.wabaDisplayPhone).replace(/\D/g, '') : '';
    const fromDigits = String(dpMsg.from).replace(/\D/g, '');
    const msgId = `dotpe-${payload.timestamp || Date.now()}-${fromDigits}-${Math.random().toString(36).slice(2, 6)}`;
    const textBody = dpMsg.body || dpMsg.button?.text || dpMsg.button?.payload || '';
    normalizedPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: {
                  phone_number_id: dotpeDisplayPhone || String(dpMeta.wabaId || ''),
                },
                contacts: [
                  {
                    wa_id: fromDigits,
                    profile: { name: dpMsg.profileName || 'Guest' },
                  },
                ],
                messages: [
                  {
                    id: msgId,
                    from: fromDigits,
                    timestamp: payload.timestamp ? String(payload.timestamp) : undefined,
                    type: 'text',
                    text: { body: String(textBody) },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
  }

  if (normalizedPayload?.object !== 'whatsapp_business_account' || !Array.isArray(normalizedPayload.entry)) {
    return { processed: 0, duplicates: 0, ignored: 0 };
  }

  let processed = 0;
  let duplicates = 0;
  let ignored = 0;

  for (const entry of normalizedPayload.entry) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      if (change?.field !== 'messages' || !change?.value) continue;
      const value = change.value;

      // Record async delivery failures from Meta (e.g. #131030 non-whitelisted recipient)
      const statuses = Array.isArray(value.statuses) ? value.statuses : [];
      if (statuses.length > 0) {
        for (const st of statuses) {
          if (st?.status === 'failed') {
            const pid = value.metadata?.phone_number_id ? String(value.metadata.phone_number_id) : '';
            const errJson = JSON.stringify(st.errors ?? st).slice(0, 400);
            logger.warn({ pid, recipient: st.recipient_id, errors: st.errors }, 'Meta async WhatsApp delivery failed');
            if (pid) {
              await WhatsAppConfig.updateOne(
                { phoneNumberId: pid },
                {
                  $set: {
                    lastAutoReplyStatus: 'FAILED',
                    lastAutoReplyError: `Delivery failed for ${st.recipient_id ?? 'recipient'}: ${errJson}`,
                    lastAutoReplyAt: new Date(),
                  },
                },
              ).catch(() => undefined);
            }
          }
        }
      }

      const messages = Array.isArray(value.messages) ? value.messages : [];
      if (messages.length === 0) continue;

      const phoneNumberId = value.metadata?.phone_number_id
        ? String(value.metadata.phone_number_id)
        : '';

      // Resolve tenant WhatsAppConfig cleanly (strictly scoped when tenant webhook URL is used)
      let config: any = null;
      if (options?.scopedConfig) {
        const sc = options.scopedConfig;
        if (sc.enabled) {
          config = sc;
        }
      } else {
        if (dotpeDisplayPhone) {
          config = await WhatsAppConfig.findOne({
            provider: 'DOTPE',
            dotpeWabaNumber: dotpeDisplayPhone,
            enabled: true,
          });
        }
        if (!config && phoneNumberId) {
          config = await WhatsAppConfig.findOne({ phoneNumberId, enabled: true });
        }

        if (!config && env.WHATSAPP_PHONE_NUMBER_ID && phoneNumberId === env.WHATSAPP_PHONE_NUMBER_ID) {
          config = await WhatsAppConfig.findOne({ enabled: true }).sort({ updatedAt: -1 });
        }
      }

      if (!config) {
        logger.warn({ phoneNumberId }, 'No active WhatsAppConfig matched incoming webhook');
        ignored += messages.length;
        continue;
      }

      const business = await Business.findOne({ _id: config.businessId, archivedAt: null }).select(
        'timezone',
      );
      const timezone = business?.timezone || 'Asia/Kolkata';

      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const contactByWaId = new Map<string, string>();
      for (const c of contacts) {
        if (c?.wa_id && c?.profile?.name) {
          contactByWaId.set(String(c.wa_id), sanitizeText(String(c.profile.name)));
        }
      }

      for (const msg of messages) {
        const messageId = msg?.id ? String(msg.id).trim() : '';
        const fromId = msg?.from ? String(msg.from).trim() : '';
        if (!messageId || !fromId) {
          ignored++;
          continue;
        }

        const existing = await WhatsAppLead.findOne({ messageId }).select('_id');
        if (existing) {
          duplicates++;
          continue;
        }

        const bizIdStr = String(config.businessId);
        const whitelistedTester = isWhitelistedTester(fromId);

        if (!whitelistedTester && isSenderBurstLimited(bizIdStr, fromId)) {
          logger.warn({ bizId: bizIdStr, fromId }, 'Ignored WhatsApp burst spam (>3 msgs/min)');
          ignored++;
          continue;
        }

        const customerName = contactByWaId.get(fromId) || 'Unknown';
        const formattedPhone = /^\d+$/.test(fromId) ? `+${fromId}` : fromId;
        const incomingMessage = extractIncomingText(msg);
        const tsSeconds = Number(msg.timestamp);
        const messageTimestamp = Number.isFinite(tsSeconds) && tsSeconds > 0
          ? new Date(tsSeconds * 1000)
          : new Date();

        const last10 = fromId.replace(/\D/g, '').slice(-10);
        const phoneRegex = last10.length >= 6 ? new RegExp(`${last10}$`) : null;

        try {
          // 1. Always log every incoming WhatsApp message to WhatsAppLead + Google Sheet
          const lead = await WhatsAppLead.create({
            businessId: config.businessId,
            whatsAppConfigId: config._id,
            messageId,
            customerName,
            whatsappId: fromId,
            phoneNumber: formattedPhone,
            incomingMessage,
            leadSource: 'WhatsApp QR',
            messageTimestamp,
            syncStatus: config.spreadsheetId ? SyncStatus.PENDING : SyncStatus.NOT_CONFIGURED,
            receivedAt: new Date(),
          });

          await syncWhatsAppLeadToSheet(lead.id, config, timezone);

          // 2. Check if customer currently has an ongoing active room booking
          const activeRoom = phoneRegex
            ? await BusinessLocation.findOne({
                businessId: config.businessId,
                activeBookingId: { $ne: null },
                assignedGuestPhone: phoneRegex,
              })
                .select('_id name activeBookingId')
                .lean()
            : null;

          const activeBooking = activeRoom?.activeBookingId
            ? await ExternalApiLog.findById(activeRoom.activeBookingId).select('_id assignedRoomName').lean()
            : phoneRegex
              ? await ExternalApiLog.findOne({
                  businessId: config.businessId,
                  phone: phoneRegex,
                  status: { $ne: 'CHECKED_OUT' },
                  assignedRoomId: { $ne: null },
                })
                  .sort({ createdAt: -1 })
                  .select('_id assignedRoomName')
                  .lean()
              : null;

          if (activeBooking) {
            // Active ongoing booking: append message to the same log row & move to top (no re-welcome/reprint)
            const bookedLog =
              (await CustomerLog.findOne({
                businessId: config.businessId,
                bookingId: activeBooking._id,
              }).select('_id')) ||
              (phoneRegex
                ? await CustomerLog.findOne({
                    businessId: config.businessId,
                    phone: phoneRegex,
                    bookingCheckedOut: { $ne: true },
                  })
                    .sort({ lastMessageAt: -1, checkInTime: -1 })
                    .select('_id')
                : null);

            if (bookedLog) {
              await appendMessageToCustomerLog({
                logId: String(bookedLog._id),
                businessId: bizIdStr,
                messageText: incomingMessage,
                timestamp: messageTimestamp,
              });
            } else {
              const newBookedLog = await CustomerLog.create({
                businessId: config.businessId,
                name: customerName || 'Guest',
                phone: formattedPhone,
                source: lead.leadSource || 'WhatsApp QR',
                checkInTime: messageTimestamp,
                lastMessageAt: messageTimestamp,
                hasUnreadMessage: true,
                messages: [{ text: incomingMessage || '(Message)', timestamp: messageTimestamp }],
                bookingId: activeBooking._id,
                bookedRoomName: activeRoom?.name || activeBooking.assignedRoomName || null,
                bookingCheckedOut: false,
                offerTitle: 'Active Guest',
                discountText: '',
                couponCode: `ACTIVE-${last10.slice(-4) || 'ROOM'}`,
                printScheduledAt: messageTimestamp,
                printed: true,
                voiceAnnounced: true,
              });
              emitToBusiness(bizIdStr, 'log:created', newBookedLog.toJSON());
            }
            processed++;
            continue;
          }

          // 3. No active booking: check 24h lock (excluding logs whose booking already checked out)
          const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
          const recentLog24h =
            !whitelistedTester && phoneRegex
              ? await CustomerLog.findOne({
                  businessId: config.businessId,
                  phone: phoneRegex,
                  bookingCheckedOut: { $ne: true },
                  lastMessageAt: { $gte: cutoff24h },
                })
                  .sort({ lastMessageAt: -1, checkInTime: -1 })
                  .select('_id')
              : null;

          if (recentLog24h) {
            await appendMessageToCustomerLog({
              logId: String(recentLog24h._id),
              businessId: bizIdStr,
              messageText: incomingMessage,
              timestamp: messageTimestamp,
            });
            processed++;
            continue;
          }

          // 4. First message (or >24h or post-checkout re-welcome): full automation + welcome slip + reply
          const automation = await triggerPostCaptureAutomation({
            businessId: bizIdStr,
            name: customerName,
            phone: formattedPhone,
            source: lead.leadSource || 'WhatsApp QR',
            timezone,
            incomingMessage,
          });
          await sendWhatsAppAutoReply({
            config,
            toWaId: fromId,
            customerName,
            formattedPhone,
            landingPageUrl: automation.activeOffer?.landingPageUrl,
            couponCode: automation.log.couponCode,
            offerTitle: automation.log.offerTitle,
          });

          // Queue sequential timed follow-up WhatsApp replies (minutes / hours)
          const seq = Array.isArray(config.autoReplySequence) ? config.autoReplySequence : [];
          if (seq.length > 0) {
            const nowMs = Date.now();
            const buttonUrl =
              automation.activeOffer?.landingPageUrl?.startsWith('https://')
                ? appendCustomerPrefill(
                    automation.activeOffer.landingPageUrl,
                    customerName,
                    formattedPhone,
                  )
                : null;
            const buttonText =
              (config.autoReplyButtonText && String(config.autoReplyButtonText).trim().slice(0, 20)) ||
              'View Offer';

            const { dateStr: schedDateStr } = formatDateAndTime(new Date(), timezone);
            await ScheduledWhatsAppReply.insertMany(
              seq.map((step: any, idx: number) => {
                const mult = step.delayUnit === 'HOURS' ? 3600_000 : 60_000;
                const personalized = String(step.message || '')
                  .replace(/\{name\}/gi, customerName)
                  .replace(/\{date\}/gi, schedDateStr)
                  .replace(/\{coupon\}/gi, automation.log.couponCode)
                  .replace(/\{offer\}/gi, automation.log.offerTitle);
                return {
                  businessId: config.businessId,
                  whatsAppConfigId: config._id,
                  stepIndex: idx,
                  toPhone: fromId.replace(/\D/g, ''),
                  customerName,
                  messageText: personalized,
                  buttonText: null,
                  buttonUrl: null,
                  sendAt: new Date(nowMs + Math.max(1, Number(step.delayValue) || 1) * mult),
                  status: 'PENDING',
                  deliveryStatus: 'PENDING',
                };
              }),
            );
          }

          processed++;
        } catch (err: any) {
          if (err?.code === 11000) {
            duplicates++;
          } else {
            throw err;
          }
        }
      }
    }
  }

  return { processed, duplicates, ignored };
}

export async function listWhatsAppLeads(
  businessId: string,
  query: {
    page: number;
    pageSize: number;
    syncStatus?: SyncStatus;
    search?: string;
  },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const filter: Record<string, unknown> = { businessId: bizObjId };
  if (query.syncStatus) filter.syncStatus = query.syncStatus;
  if (query.search) {
    const rx = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { customerName: rx },
      { phoneNumber: rx },
      { whatsappId: rx },
      { incomingMessage: rx },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    WhatsAppLead.countDocuments(filter),
    WhatsAppLead.find(filter)
      .sort({ messageTimestamp: -1 })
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

export async function getWhatsAppStats(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [totalLeads, todayLeads, recentMessages] = await Promise.all([
    WhatsAppLead.countDocuments({ businessId: bizObjId }),
    WhatsAppLead.countDocuments({
      businessId: bizObjId,
      messageTimestamp: { $gte: startOfToday },
    }),
    WhatsAppLead.find({ businessId: bizObjId })
      .sort({ messageTimestamp: -1 })
      .limit(5),
  ]);

  return {
    totalLeads,
    todayLeads,
    recentMessages: recentMessages.map((m) => m.toJSON()),
  };
}

export async function retryWhatsAppLeadSync(businessId: string, leadId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const leadObjId = parseObjectId(leadId, 'leadId');

  const lead = await WhatsAppLead.findOne({ _id: leadObjId, businessId: bizObjId });
  if (!lead) throw Errors.notFound('WhatsApp lead not found');

  const [config, business] = await Promise.all([
    WhatsAppConfig.findOne({ businessId: bizObjId }),
    Business.findById(bizObjId).select('timezone'),
  ]);
  if (!config || !config.spreadsheetId) {
    throw Errors.badRequest('No Google Spreadsheet is configured for WhatsApp Leads');
  }

  return syncWhatsAppLeadToSheet(lead.id, config, business?.timezone || 'Asia/Kolkata');
}

export async function syncUnsyncedWhatsAppLeads(
  businessId: string,
  options?: { includeSynced?: boolean },
) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const [config, business] = await Promise.all([
    WhatsAppConfig.findOne({ businessId: bizObjId }),
    Business.findById(bizObjId).select('timezone'),
  ]);
  if (!config || !config.spreadsheetId) {
    throw Errors.badRequest('No Google Spreadsheet is configured for WhatsApp Leads');
  }

  const filter: Record<string, unknown> = { businessId: bizObjId };
  if (!options?.includeSynced) {
    filter.syncStatus = { $in: [SyncStatus.PENDING, SyncStatus.FAILED, SyncStatus.NOT_CONFIGURED] };
  }

  const pending = await WhatsAppLead.find(filter)
    .sort({ messageTimestamp: 1 })
    .limit(100);

  let synced = 0;
  let failed = 0;
  let lastError: string | null = null;
  const tz = business?.timezone || 'Asia/Kolkata';

  for (const lead of pending) {
    const res = await syncWhatsAppLeadToSheet(lead.id, config, tz);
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

export async function processPendingWhatsAppSyncs(limit = 20): Promise<number> {
  const now = new Date();
  const graceCutoff = new Date(now.getTime() - 15_000);
  const pending = await WhatsAppLead.find({
    $or: [
      { syncStatus: SyncStatus.FAILED },
      { syncStatus: SyncStatus.PENDING, receivedAt: { $lte: graceCutoff } },
    ],
    $and: [{ $or: [{ syncLockedUntil: null }, { syncLockedUntil: { $lte: now } }] }],
  })
    .sort({ messageTimestamp: 1 })
    .limit(limit);

  if (pending.length === 0) return 0;

  let synced = 0;
  for (const lead of pending) {
    const [config, business] = await Promise.all([
      WhatsAppConfig.findById(lead.whatsAppConfigId),
      Business.findById(lead.businessId).select('timezone'),
    ]);
    if (!config?.spreadsheetId) continue;
    const res = await syncWhatsAppLeadToSheet(lead.id, config, business?.timezone || 'Asia/Kolkata');
    if (res.syncStatus === SyncStatus.SYNCED) synced++;
  }
  return synced;
}

export async function createWhatsAppSpreadsheet(
  businessId: string,
  userId: string,
  title?: string,
) {
  const existing = await getOrCreateWhatsAppConfig(businessId);
  const targetTitle =
    sanitizeText(title || '') || `${existing.businessName} — WhatsApp Leads`;
  const targetTab = existing.sheetName || 'WhatsApp Leads';

  const created = await createNewSpreadsheet(businessId, targetTitle, targetTab);
  const bizObjId = parseObjectId(businessId, 'businessId');
  await WhatsAppConfig.updateOne(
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
    action: 'WHATSAPP_SPREADSHEET_CREATED',
    resourceType: 'WhatsAppConfig',
    metadata: { spreadsheetId: created.spreadsheetId },
  });

  await syncUnsyncedWhatsAppLeads(businessId, { includeSynced: true }).catch(() => undefined);
  return { config: await getOrCreateWhatsAppConfig(businessId), created };
}

export async function sendDirectWhatsAppMessage(params: {
  businessId: string;
  toPhone: string;
  messageText: string;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const bizObjId = parseObjectId(params.businessId, 'businessId');
  const config = await WhatsAppConfig.findOne({ businessId: bizObjId });

  if (config?.provider === 'DOTPE') {
    const dotpeWaba = config.dotpeWabaNumber || config.whatsappNumber?.replace(/\D/g, '') || '';
    const dotpeKey = config.encryptedDotpeApiKey ? decryptSecret(config.encryptedDotpeApiKey) : '';
    if (!dotpeWaba || !dotpeKey) {
      return { sent: false, error: 'DotPe WABA Number or API Key is not configured.' };
    }
    return sendDotPeFreeFormMessage({
      wabaNumber: dotpeWaba,
      apiKey: dotpeKey,
      toPhone: params.toPhone,
      bodyText: params.messageText,
    });
  }

  const phoneNumberId = config?.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = config?.encryptedAccessToken
    ? decryptSecret(config.encryptedAccessToken)
    : env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    return {
      sent: false,
      error: 'WhatsApp Phone Number ID or Access Token is not configured for this business.',
    };
  }

  const recipientDigits = params.toPhone.replace(/\D/g, '');
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'text',
        text: { body: params.messageText },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { sent: false, error: `Meta Graph API HTTP ${res.status}: ${errBody.slice(0, 240)}` };
    }
    const data = (await res.json()) as { messages?: Array<{ id: string }> };
    return { sent: true, messageId: data.messages?.[0]?.id };
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Network error calling Meta Graph API' };
  }
}

export async function processScheduledWhatsAppReplies(): Promise<number> {
  const now = new Date();
  let sentCount = 0;

  for (let i = 0; i < 20; i++) {
    const job = await ScheduledWhatsAppReply.findOneAndUpdate(
      { status: 'PENDING', sendAt: { $lte: now } },
      { $set: { status: 'SENT', sentAt: now } },
      { sort: { sendAt: 1 }, new: true },
    );
    if (!job) break;

    const config = await WhatsAppConfig.findById(job.whatsAppConfigId);

    if (config?.provider === 'DOTPE') {
      const dotpeWaba = config.dotpeWabaNumber || config.whatsappNumber?.replace(/\D/g, '') || '';
      const dotpeKey = config.encryptedDotpeApiKey ? decryptSecret(config.encryptedDotpeApiKey) : '';
      if (!dotpeWaba || !dotpeKey) {
        await ScheduledWhatsAppReply.updateOne(
          { _id: job._id },
          { $set: { status: 'FAILED', error: 'Missing DotPe WABA Number or API Key' } },
        );
        continue;
      }
      const dotpeRes = await sendDotPeFreeFormMessage({
        wabaNumber: dotpeWaba,
        apiKey: dotpeKey,
        toPhone: job.toPhone,
        bodyText: job.messageText,
      });
      if (!dotpeRes.sent) {
        await ScheduledWhatsAppReply.updateOne(
          { _id: job._id },
          {
            $set: {
              status: 'FAILED',
              deliveryStatus: 'FAILED',
              error: dotpeRes.error || 'DotPe send failed',
            },
          },
        );
      } else {
        await ScheduledWhatsAppReply.updateOne(
          { _id: job._id },
          {
            $set: {
              deliveryStatus: 'SENT',
              externalJobId: dotpeRes.messageId || null,
              error: null,
            },
          },
        );
        sentCount++;
      }
      continue;
    }

    const phoneNumberId = config?.phoneNumberId || env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = config?.encryptedAccessToken
      ? decryptSecret(config.encryptedAccessToken)
      : env.WHATSAPP_ACCESS_TOKEN;

    if (!phoneNumberId || !accessToken) {
      await ScheduledWhatsAppReply.updateOne(
        { _id: job._id },
        { $set: { status: 'FAILED', error: 'Missing WhatsApp Phone Number ID or Access Token' } },
      );
      continue;
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: job.toPhone,
      type: 'text',
      text: { body: job.messageText },
    };

    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        await ScheduledWhatsAppReply.updateOne(
          { _id: job._id },
          {
            $set: {
              status: 'FAILED',
              deliveryStatus: 'FAILED',
              error: `HTTP ${res.status}: ${errText.slice(0, 300)}`,
            },
          },
        );
      } else {
        await ScheduledWhatsAppReply.updateOne(
          { _id: job._id },
          { $set: { deliveryStatus: 'SENT', error: null } },
        );
        sentCount++;
      }
    } catch (err: any) {
      await ScheduledWhatsAppReply.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'FAILED',
            deliveryStatus: 'FAILED',
            error: err?.message || 'Network error',
          },
        },
      );
    }
  }

  return sentCount;
}
