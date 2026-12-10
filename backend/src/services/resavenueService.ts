import { logger } from '../config/logger.js';
import { ExternalApiLog, ResAvenueConfig, parseObjectId } from '../models/index.js';
import { appendIdempotentModuleRow } from '../integrations/googleSheets.js';
import { emitToBusiness } from '../realtime/socketServer.js';

function getTagText(xml: string, tag: string): string {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m?.[1]?.trim() ?? '';
}

function getAttr(xml: string, tag: string, attr: string): string {
  const tagRe = new RegExp(`<(?:[\\w-]+:)?${tag}\\b([^>]*)>`, 'i');
  const tagMatch = xml.match(tagRe);
  if (!tagMatch?.[1]) return '';
  const attrRe = new RegExp(`\\b${attr}=["']([^"']*)["']`, 'i');
  const attrMatch = tagMatch[1].match(attrRe);
  return attrMatch?.[1]?.trim() ?? '';
}

export interface ParsedResAvenueBooking {
  hotelCode: string;
  username: string;
  password: string;
  bookingRef: string;
  otaId: string;
  resStatus: string;
  channel: string;
  guestName: string;
  phone: string;
  email: string;
  roomType: string;
  bookingDate: string;
  checkIn: string;
  checkOut: string;
  amount: number;
  payableToHotel: number;
  payStatus: string;
  payAtHotel: string;
}

export function parseOtaHotelResNotifXml(xml: string): ParsedResAvenueBooking {
  const hotelCode = getTagText(xml, 'hotelcode') || getAttr(xml, 'BasicPropertyInfo', 'HotelCode');
  const username = getTagText(xml, 'UserName');
  const password = getTagText(xml, 'Password');

  const bookingRef =
    getAttr(xml, 'UniqueID', 'ID') ||
    getAttr(xml, 'UniqueID', 'OTA_ID') ||
    `RES-${Date.now()}`;
  const otaId = getAttr(xml, 'UniqueID', 'OTA_ID');
  const resStatus = getAttr(xml, 'OTA_HotelResNotifRQ', 'ResStatus') || 'Commit';
  const channel =
    getTagText(xml, 'CompanyName') ||
    getTagText(xml, 'BookingSource') ||
    getAttr(xml, 'BookingChannel', 'Type') ||
    'ResAvenue';

  const givenName = getTagText(xml, 'GivenName');
  const surname = getTagText(xml, 'Surname');
  const guestName = [givenName, surname].filter(Boolean).join(' ').trim() || 'Guest';

  const phone = getAttr(xml, 'Telephone', 'PhoneNumber') || '';
  const email = getTagText(xml, 'Email') || '';
  const roomType = getAttr(xml, 'RoomDescription', 'Name') || '';
  const bookingDate =
    getAttr(xml, 'HotelReservation', 'CreateDateTime') ||
    getAttr(xml, 'OTA_HotelResNotifRQ', 'TimeStamp') ||
    '';
  const checkIn = getAttr(xml, 'TimeSpan', 'Start') || '';
  const checkOut = getAttr(xml, 'TimeSpan', 'End') || '';

  const amountStr =
    getAttr(xml, 'Total', 'TotalBookingAmount') ||
    getAttr(xml, 'Total', 'AmountBeforeTax') ||
    '0';
  const amount = Number(amountStr) || 0;
  const payableToHotel = Number(getTagText(xml, 'PayableToHotel')) || 0;
  const payStatus = getTagText(xml, 'PayStatus') || resStatus;
  const payAtHotel = getTagText(xml, 'PayAtHotel') || '';

  return {
    hotelCode,
    username,
    password,
    bookingRef,
    otaId,
    resStatus,
    channel,
    guestName,
    phone,
    email,
    roomType,
    bookingDate,
    checkIn,
    checkOut,
    amount,
    payableToHotel,
    payStatus,
    payAtHotel,
  };
}

export async function getOrCreateResAvenueConfig(businessId: string) {
  const bizObjId = parseObjectId(businessId, 'businessId');
  let config = await ResAvenueConfig.findOne({ businessId: bizObjId });
  if (!config) {
    config = await ResAvenueConfig.create({ businessId: bizObjId });
  }
  return config;
}

const RESAVENUE_SHEET_HEADERS = [
  'Booking Ref',
  'Booking Date',
  'Guest Name',
  'Phone',
  'Email',
  'Channel',
  'Room Type',
  'Check-In',
  'Check-Out',
  'Amount (INR)',
  'Pay Status',
  'Received At',
];

export async function handleResAvenueWebhook(
  businessId: string,
  rawXml: string,
  incomingHeaders?: { contentType?: string; authorization?: string },
): Promise<{
  ok: boolean;
  statusCode: number;
  contentType: string;
  xmlResponse: string;
}> {
  const config = await getOrCreateResAvenueConfig(businessId);
  const parsed = parseOtaHotelResNotifXml(rawXml);

  if (!config.enabled) {
    return {
      ok: false,
      statusCode: 403,
      contentType: 'application/xml; charset=utf-8',
      xmlResponse:
        '<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05" Version="1.0"><Errors><Error Type="6">ResAvenue integration disabled</Error></Errors></OTA_HotelResNotifRS>',
    };
  }

  // Verify credentials strictly when configured
  if (config.username && (!parsed.username || parsed.username.toLowerCase() !== config.username.toLowerCase())) {
    logger.warn({ businessId, gotUser: parsed.username }, 'ResAvenue username mismatch');
  }
  if (config.password && parsed.password !== config.password) {
    logger.warn({ businessId }, 'ResAvenue password missing or mismatch');
    return {
      ok: false,
      statusCode: 403,
      contentType: 'application/xml; charset=utf-8',
      xmlResponse:
        '<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05" Version="1.0"><Errors><Error Type="4">Authentication failed</Error></Errors></OTA_HotelResNotifRS>',
    };
  }

  const bizObjId = parseObjectId(businessId, 'businessId');
  const statusLabel = parsed.payStatus || parsed.resStatus || 'CONFIRMED';

  const doc = await ExternalApiLog.findOneAndUpdate(
    { businessId: bizObjId, bookingRef: parsed.bookingRef },
    {
      $set: {
        provider: `ResAvenue (${parsed.channel})`,
        guestName: parsed.guestName,
        phone: parsed.phone || 'N/A',
        amount: parsed.amount,
        status: statusLabel,
        bookingDate: parsed.bookingDate || null,
        checkIn: parsed.checkIn || null,
        checkOut: parsed.checkOut || null,
        roomType: parsed.roomType || null,
        rawPayload: {
          ...parsed,
          rawXml,
        },
      },
    },
    { upsert: true, new: true },
  );

  emitToBusiness(businessId, 'resavenue:booking-created', doc.toJSON());

  // Real-time Google Sheet append if configured
  if (config.spreadsheetId) {
    try {
      await appendIdempotentModuleRow({
        businessId,
        spreadsheetId: config.spreadsheetId,
        sheetName: config.sheetName || 'ResAvenue Bookings',
        headers: RESAVENUE_SHEET_HEADERS,
        rowValues: [
          parsed.bookingRef,
          parsed.bookingDate || new Date().toISOString(),
          parsed.guestName,
          parsed.phone || '',
          parsed.email || '',
          parsed.channel,
          parsed.roomType,
          parsed.checkIn,
          parsed.checkOut,
          parsed.amount,
          statusLabel,
          new Date().toISOString(),
        ],
        uniqueColumnLetter: 'A',
        uniqueId: parsed.bookingRef,
        headerSynced: config.headerSynced,
      });
      if (!config.headerSynced) {
        await ResAvenueConfig.updateOne({ _id: config._id }, { $set: { headerSynced: true } });
      }
    } catch (err) {
      logger.warn({ err, businessId, bookingRef: parsed.bookingRef }, 'ResAvenue Google Sheet append failed');
    }
  }

  // Relay raw XML + Content-Type + Authorization to existing PMS endpoint and pass back its 2xx XML response
  if (
    config.forwardUrl &&
    config.forwardUrl.startsWith('http') &&
    !config.forwardUrl.includes('/api/webhooks/resavenue')
  ) {
    const targetUrl = config.forwardUrl;
    try {
      const forwardHeaders: Record<string, string> = {
        'Content-Type': incomingHeaders?.contentType || 'application/xml; charset=utf-8',
      };
      if (incomingHeaders?.authorization) {
        forwardHeaders.Authorization = incomingHeaders.authorization;
      }

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: forwardHeaders,
        body: rawXml,
        signal: AbortSignal.timeout(10000),
      });
      const upstreamBody = await upstream.text();
      if (upstream.ok && upstreamBody.trim()) {
        return {
          ok: true,
          statusCode: upstream.status,
          contentType: upstream.headers.get('content-type') || 'application/xml; charset=utf-8',
          xmlResponse: upstreamBody,
        };
      }
      logger.warn(
        { targetUrl, status: upstream.status },
        'Upstream PMS relay returned non-OK status; returning HotMag OTA_HotelResNotifRS Success',
      );
    } catch (err) {
      logger.warn({ err, targetUrl }, 'Upstream PMS relay failed/timed out; returning HotMag OTA_HotelResNotifRS Success');
    }
  }

  return {
    ok: true,
    statusCode: 200,
    contentType: 'application/xml; charset=utf-8',
    xmlResponse:
      '<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05" Version="1.0"><Success/></OTA_HotelResNotifRS>',
  };
}
