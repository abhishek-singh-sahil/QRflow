import crypto from 'node:crypto';
import { logger } from '../config/logger.js';
import { CustomerLog, DailyOffer, parseObjectId } from '../models/index.js';
import type { DayOfWeek } from '../models/DailyOffer.js';
import { emitToBusiness } from '../realtime/socketServer.js';

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Mon: 'MONDAY',
  Tue: 'TUESDAY',
  Wed: 'WEDNESDAY',
  Thu: 'THURSDAY',
  Fri: 'FRIDAY',
  Sat: 'SATURDAY',
  Sun: 'SUNDAY',
};

export function getCurrentDayOfWeek(timezone = 'Asia/Kolkata'): DayOfWeek {
  try {
    const short = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
    }).format(new Date());
    return WEEKDAY_MAP[short] || 'MONDAY';
  } catch {
    return 'MONDAY';
  }
}

export async function resolveActiveOfferForToday(businessId: string, timezone = 'Asia/Kolkata') {
  const bizObjId = parseObjectId(businessId, 'businessId');
  const today = getCurrentDayOfWeek(timezone);

  const dayOffer = await DailyOffer.findOne({
    businessId: bizObjId,
    dayOfWeek: today,
    isActive: true,
  });
  if (dayOffer) return dayOffer;

  return DailyOffer.findOne({
    businessId: bizObjId,
    dayOfWeek: 'DEFAULT',
    isActive: true,
  });
}

function generateCouponCode(prefix: string, dayOfWeek: string): string {
  const cleanPrefix = (prefix || 'DIVINE').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 12) || 'DIVINE';
  const dayFull = (dayOfWeek || 'DEFAULT').toUpperCase();
  const num = crypto.randomInt(1000, 9999);
  return `${cleanPrefix}-${dayFull}-${num}`;
}

export function buildPrintSlipPayload(log: {
  id: string;
  businessId: any;
  name: string;
  phone: string;
  couponCode: string;
  offerTitle: string;
  discountText: string;
  termsAndConditions: string;
  validHours?: string;
  landingPageUrl: string;
  paymentQrDataUrl?: string | null;
  hotelLogoDataUrl?: string | null;
  importantContacts?: string;
  menuHighlights?: string;
  checkInTime: Date;
}) {
  return {
    logId: log.id,
    businessId: String(log.businessId),
    name: log.name,
    phone: log.phone,
    couponCode: log.couponCode,
    offerTitle: log.offerTitle,
    discountText: log.discountText,
    termsAndConditions: log.termsAndConditions,
    validHours: log.validHours || 'Valid Today',
    landingPageUrl: log.landingPageUrl,
    paymentQrDataUrl: log.paymentQrDataUrl || null,
    hotelLogoDataUrl: log.hotelLogoDataUrl || null,
    importantContacts: log.importantContacts || '',
    menuHighlights: log.menuHighlights || '',
    timestamp: (log.checkInTime || new Date()).toISOString(),
  };
}

export async function buildLivePrintSlipPayload(log: any) {
  const base = buildPrintSlipPayload(log);
  try {
    const activeOffer = await resolveActiveOfferForToday(String(log.businessId));
    if (activeOffer) {
      return {
        ...base,
        offerTitle: activeOffer.offerTitle || base.offerTitle,
        discountText: activeOffer.discountText || base.discountText,
        termsAndConditions: activeOffer.termsAndConditions || base.termsAndConditions,
        validHours: activeOffer.validHours || base.validHours,
        paymentQrDataUrl: activeOffer.paymentQrDataUrl ?? base.paymentQrDataUrl ?? null,
        hotelLogoDataUrl: activeOffer.hotelLogoDataUrl ?? base.hotelLogoDataUrl ?? null,
        importantContacts: activeOffer.importantContacts || base.importantContacts || '',
        menuHighlights: activeOffer.menuHighlights || base.menuHighlights || '',
      };
    }
  } catch (err) {
    logger.warn({ err }, 'Could not resolve live offer for print payload; using log snapshot');
  }
  return base;
}

export async function buildRoomQueryPrintSlipPayload(queryDoc: {
  id: string;
  businessId: any;
  roomNumber: string;
  category: string;
  message: string;
  guestName?: string | null;
  guestPhone?: string | null;
  createdAt?: Date;
}) {
  const businessId = String(queryDoc.businessId);
  let activeOffer: any = null;
  try {
    activeOffer = await resolveActiveOfferForToday(businessId);
  } catch (err) {
    logger.warn({ err }, 'Could not resolve active offer for room query slip');
  }

  return {
    slipType: 'room-query' as const,
    queryId: queryDoc.id,
    businessId,
    roomNumber: queryDoc.roomNumber,
    category: queryDoc.category,
    message: queryDoc.message,
    name: queryDoc.guestName || 'Guest',
    phone: queryDoc.guestPhone || '-',
    hotelLogoDataUrl: activeOffer?.hotelLogoDataUrl ?? null,
    importantContacts: activeOffer?.importantContacts || '',
    paymentQrDataUrl: activeOffer?.paymentQrDataUrl ?? null,
    timestamp: (queryDoc.createdAt || new Date()).toISOString(),
  };
}

export async function appendMessageToCustomerLog(params: {
  logId: string;
  businessId: string;
  messageText: string;
  timestamp?: Date;
}) {
  const ts = params.timestamp || new Date();
  const cleanText = String(params.messageText || '').trim() || '(Message)';
  const updated = await CustomerLog.findByIdAndUpdate(
    params.logId,
    {
      $push: { messages: { text: cleanText, timestamp: ts } },
      $set: { lastMessageAt: ts, hasUnreadMessage: true },
    },
    { new: true },
  );
  if (updated) {
    emitToBusiness(params.businessId, 'log:updated', updated.toJSON());
  }
  return updated;
}

export async function triggerPostCaptureAutomation(params: {
  businessId: string;
  name: string;
  phone: string;
  source?: string;
  timezone?: string;
  incomingMessage?: string;
}) {
  const {
    businessId,
    name,
    phone,
    source = 'WhatsApp QR',
    timezone = 'Asia/Kolkata',
    incomingMessage = '',
  } = params;
  const bizObjId = parseObjectId(businessId, 'businessId');
  const activeOffer = await resolveActiveOfferForToday(businessId, timezone);

  const dayOfWeek = activeOffer?.dayOfWeek ?? getCurrentDayOfWeek(timezone);
  const couponCode = generateCouponCode(activeOffer?.couponPrefix || 'DIVINE', dayOfWeek);
  const delayMinutes = activeOffer?.printDelayMinutes ?? 0;
  const now = new Date();
  const printScheduledAt = new Date(now.getTime() + delayMinutes * 60_000);
  const cleanMsg = String(incomingMessage || '').trim();

  const log = await CustomerLog.create({
    businessId: bizObjId,
    name: name || 'Guest',
    phone,
    source,
    checkInTime: now,
    lastMessageAt: now,
    hasUnreadMessage: true,
    messages: cleanMsg ? [{ text: cleanMsg, timestamp: now }] : [],
    assignedOfferId: activeOffer?._id ?? null,
    offerTitle: activeOffer?.offerTitle || 'Welcome to Motel Divine',
    discountText: activeOffer?.discountText || 'Enjoy a complimentary welcome beverage on your visit!',
    couponCode,
    termsAndConditions:
      activeOffer?.termsAndConditions ||
      'Valid on dine-in or stay during active hours. One coupon per check-in.',
    landingPageUrl: activeOffer?.landingPageUrl || 'https://qrformflow.vercel.app',
    paymentQrDataUrl: activeOffer?.paymentQrDataUrl || null,
    voiceAnnounced: false,
    printed: false,
    printDispatchedAt: delayMinutes === 0 ? now : null,
    printScheduledAt,
  });

  // 1. Immediate voice welcome event
  emitToBusiness(businessId, 'guest:welcome-voice', {
    id: log.id,
    businessId,
    name: log.name,
    phone: log.phone,
    source: log.source,
    checkInTime: log.checkInTime.toISOString(),
  });

  // 2. Immediate print if printDelayMinutes === 0
  if (delayMinutes === 0) {
    emitToBusiness(
      businessId,
      'guest:print-slip',
      await buildLivePrintSlipPayload(log),
    );
  }

  // 3. Live dashboard log update
  emitToBusiness(businessId, 'log:created', log.toJSON());

  return { log, activeOffer };
}

export async function handleRepeatCheckInToday(params: {
  businessId: string;
  name: string;
  phone: string;
  startOfToday: Date;
}) {
  const bizObjId = parseObjectId(params.businessId, 'businessId');
  const existingLog = await CustomerLog.findOne({
    businessId: bizObjId,
    phone: params.phone,
    checkInTime: { $gte: params.startOfToday },
  }).sort({ checkInTime: -1 });

  if (!existingLog) {
    return null;
  }

  // Ask the reception desktop app before re-printing on same-day repeat scan
  emitToBusiness(params.businessId, 'guest:confirm-reprint', {
    ...buildPrintSlipPayload(existingLog),
    repeatNotice: `${params.name || existingLog.name} (${params.phone}) already checked in today.`,
  });

  return existingLog;
}

export async function processScheduledPrintJobs(): Promise<number> {
  const now = new Date();
  let dispatched = 0;

  for (let i = 0; i < 25; i++) {
    const log = await CustomerLog.findOneAndUpdate(
      {
        printed: false,
        printDispatchedAt: null,
        printScheduledAt: { $lte: now },
      },
      { $set: { printDispatchedAt: now } },
      { sort: { printScheduledAt: 1 }, new: true },
    );
    if (!log) break;

    const bizId = String(log.businessId);
    const slipPayload = await buildLivePrintSlipPayload(log);
    emitToBusiness(bizId, 'guest:print-slip', slipPayload);
    emitToBusiness(bizId, 'log:updated', log.toJSON());
    dispatched++;
    logger.info({ logId: log.id, businessId: bizId, couponCode: log.couponCode }, 'Dispatched scheduled thermal print job');
  }

  return dispatched;
}
