import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { decryptSecret } from '../utils/crypto.js';
import { AppError, Errors } from '../utils/errors.js';

export interface PineLabsLinkResult {
  paymentLinkUrl: string;
  gatewayOrderId: string | null;
}

function resolveBaseUrl(config: {
  pineLabsEnvironment?: string;
  pineLabsApiBaseUrl?: string | null;
}): string {
  if (config.pineLabsApiBaseUrl && config.pineLabsApiBaseUrl.trim()) {
    return config.pineLabsApiBaseUrl.trim().replace(/\/$/, '');
  }
  return config.pineLabsEnvironment === 'PRODUCTION'
    ? 'https://api.pluralpay.in'
    : 'https://pluraluat.v2.pinepg.in';
}

export function hasPineLabsCredentials(config: {
  pineLabsMerchantId?: string | null;
  pineLabsClientId?: string | null;
  encryptedPineLabsSecret?: string | null;
}): boolean {
  return Boolean(
    config.pineLabsMerchantId && config.pineLabsClientId && config.encryptedPineLabsSecret,
  );
}

/**
 * Requests a verified payment link from Pine Labs Plural Online Pay-by-Link API.
 * Uses OAuth2 client credentials -> Pay-by-Link creation endpoint.
 */
export async function createPineLabsPaymentLink(params: {
  config: {
    publicSlug: string;
    businessName: string;
    pineLabsEnvironment?: string;
    pineLabsMerchantId?: string | null;
    pineLabsClientId?: string | null;
    encryptedPineLabsSecret?: string | null;
    pineLabsApiBaseUrl?: string | null;
  };
  amountInr: number;
  customerName: string;
  customerPhone: string;
  referenceId: string;
}): Promise<PineLabsLinkResult> {
  const { config, amountInr, customerName, customerPhone, referenceId } = params;
  if (!hasPineLabsCredentials(config)) {
    throw Errors.badRequest(
      'Pine Labs API credentials are not configured yet. Add Merchant ID, Client ID, and Client Secret in QR Payments.',
      undefined,
      'PINELABS_NOT_CONFIGURED',
    );
  }

  const clientSecret = decryptSecret(config.encryptedPineLabsSecret!);
  const baseUrl = resolveBaseUrl(config);
  const amountPaise = Math.round(amountInr * 100);
  const phoneDigits = customerPhone.replace(/\D/g, '').slice(-10);

  // Step 1: Obtain Pine Labs OAuth access token
  const tokenRes = await fetch(`${baseUrl}/api/auth/v1/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.pineLabsClientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    logger.warn({ status: tokenRes.status, errText }, 'Pine Labs token request failed');
    throw new AppError(502, 'PINELABS_AUTH_FAILED', `Pine Labs authentication failed (${tokenRes.status}). Check your Client ID and Secret.`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new AppError(502, 'PINELABS_NO_TOKEN', 'Pine Labs did not return an access token.');
  }

  // Step 2: Create Pay-by-Link
  const callbackOrigin = env.APP_URL.startsWith('https://')
    ? env.APP_URL.replace(/\/$/, '')
    : 'https://qrformflow.vercel.app';
  const apiOrigin = env.API_URL.startsWith('https://')
    ? env.API_URL.replace(/\/$/, '')
    : 'https://qrflow-cfme.onrender.com';

  const linkRes = await fetch(`${baseUrl}/api/pay/v1/paymentlink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      'Content-Type': 'application/json',
      'Request-Timestamp': new Date().toISOString(),
      'Request-ID': referenceId,
    },
    body: JSON.stringify({
      merchant_id: config.pineLabsMerchantId,
      merchant_payment_link_reference: referenceId,
      amount: {
        value: amountPaise,
        currency: 'INR',
      },
      description: `${config.businessName} Payment (${referenceId})`,
      allowed_payment_methods: ['UPI', 'CARD', 'NETBANKING'],
      customer: {
        first_name: customerName.split(' ')[0] || customerName,
        last_name: customerName.split(' ').slice(1).join(' ') || undefined,
        mobile_number: phoneDigits,
        country_code: '91',
      },
      callback_url: `${callbackOrigin}/pay/${encodeURIComponent(config.publicSlug)}?paid=1&ref=${encodeURIComponent(referenceId)}`,
      webhook_url: `${apiOrigin}/api/webhooks/pinelabs/${encodeURIComponent(config.publicSlug)}`,
    }),
  });

  if (!linkRes.ok) {
    const errText = await linkRes.text().catch(() => '');
    logger.warn({ status: linkRes.status, errText }, 'Pine Labs payment link creation failed');
    throw new AppError(502, 'PINELABS_LINK_FAILED', `Pine Labs Pay-by-Link failed (${linkRes.status}).`);
  }

  const linkData = (await linkRes.json()) as {
    payment_link?: string;
    redirect_url?: string;
    url?: string;
    payment_link_id?: string;
    order_id?: string;
  };
  const paymentLinkUrl = linkData.payment_link || linkData.redirect_url || linkData.url || '';
  if (!paymentLinkUrl) {
    throw new AppError(502, 'PINELABS_NO_URL', 'Pine Labs did not return a payment link URL.');
  }

  return {
    paymentLinkUrl,
    gatewayOrderId: linkData.payment_link_id || linkData.order_id || null,
  };
}
