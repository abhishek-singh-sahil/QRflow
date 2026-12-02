import crypto from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startTestDatabase, resetDatabaseData, stopTestDatabase } from './helpers/testDb.js';
import { PaymentSubmission, WhatsAppLead } from '../src/models/index.js';

let app: any;
let googleSheets: any;
let envMod: any;
let prevVerifyToken: string | undefined;
let prevAppSecret: string | undefined;

beforeAll(async () => {
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'test-verify-token-123';
  process.env.WHATSAPP_APP_SECRET = 'test-meta-app-secret-456';
  await startTestDatabase();
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
  googleSheets = await import('../src/integrations/googleSheets.js');
  envMod = await import('../src/config/env.js');
  prevVerifyToken = envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  prevAppSecret = envMod.env.WHATSAPP_APP_SECRET;
  envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'test-verify-token-123';
  envMod.env.WHATSAPP_APP_SECRET = 'test-meta-app-secret-456';
});

afterAll(async () => {
  if (envMod?.env) {
    envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = prevVerifyToken;
    envMod.env.WHATSAPP_APP_SECRET = prevAppSecret;
  }
  await stopTestDatabase();
});

beforeEach(async () => {
  googleSheets.setModuleSheetsAdapter(null);
  await resetDatabaseData();
});

describe('QR Payment & WhatsApp Lead Modules + Multi-Tenant Isolation', () => {
  it('supports QR Payment config, customer Pay Now -> UPI intent, Google Sheets sync, and manual Paid/Not Paid verification', async () => {
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({
      fullName: 'Rohan Kapoor',
      email: 'rohan@clubheritage.com',
      password: 'Password1234',
      businessName: 'Club Heritage Lounge',
      businessCategory: 'RESTAURANT',
    });

    const sheetRows: Array<{ headers: string[]; row: unknown[] }> = [];
    let updatedStatusCell: string | null = null;

    googleSheets.setModuleSheetsAdapter({
      appendRow: async (input: any) => {
        sheetRows.push({ headers: input.headers, row: input.rowValues });
        return { alreadyPresent: false };
      },
      updateCellByUniqueId: async (input: any) => {
        updatedStatusCell = input.newValue;
        return true;
      },
      validateSpreadsheet: async (_biz: string, spreadsheetId: string) => ({
        spreadsheetId,
        title: 'Heritage Payments',
        url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
        sheets: ['Entry Payments'],
        sheetReady: true,
      }),
    });

    const cfgUpdate = await owner.put('/api/payments/config').send({
      enabled: true,
      businessName: 'Club Heritage Lounge',
      upiId: 'clubheritage@okaxis',
      upiPayeeName: 'Club Heritage',
      entryFeeAmount: 150,
      spreadsheetIdOrUrl: 'https://docs.google.com/spreadsheets/d/1AbCDefGhIjKlMnOpQrStUvWxYz/edit',
      sheetName: 'Entry Payments',
    });
    expect(cfgUpdate.status).toBe(200);
    expect(cfgUpdate.body.config.spreadsheetId).toBe('1AbCDefGhIjKlMnOpQrStUvWxYz');
    expect(cfgUpdate.body.config.pngDataUrl).toContain('data:image/png;base64');

    const slug = cfgUpdate.body.config.publicSlug;
    const qrToken = cfgUpdate.body.config.qrToken;

    // Public GET payment page
    const pubGet = await request(app).get(`/api/public/payments/${slug}?t=${encodeURIComponent(qrToken)}`);
    expect(pubGet.status).toBe(200);
    expect(pubGet.body.payment.entryFeeAmount).toBe(150);

    // Public Pay Now submit with idempotency key
    const idem = 'pay-idem-key-0001';
    const submitRes = await request(app)
      .post(`/api/public/payments/${slug}/submit`)
      .set('X-Idempotency-Key', idem)
      .send({
        customerName: 'Ananya Verma',
        mobileNumber: '9876543210',
        qrToken,
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.paymentStatus).toBe('Pending Manual Verification');
    expect(submitRes.body.referenceId).toMatch(/^ENT-/);
    expect(submitRes.body.upiIntentUrl).toContain('upi://pay?');
    expect(submitRes.body.upiIntentUrl).toContain('pa=clubheritage%40okaxis');
    expect(submitRes.body.upiIntentUrl).toContain('am=150');

    // Google Sheet recorded headers and row
    expect(sheetRows).toHaveLength(1);
    expect(sheetRows[0]!.headers).toEqual([
      'Customer Name',
      'Mobile Number',
      'Entry Amount',
      'Submission Date',
      'Submission Time',
      'Payment Status',
      'Entry Reference ID',
    ]);
    expect(sheetRows[0]!.row[0]).toBe('Ananya Verma');
    expect(sheetRows[0]!.row[5]).toBe('Pending Manual Verification');

    // Duplicate click returns 200 idempotently without duplicate row
    const dupRes = await request(app)
      .post(`/api/public/payments/${slug}/submit`)
      .set('X-Idempotency-Key', idem)
      .send({
        customerName: 'Ananya Verma',
        mobileNumber: '9876543210',
        qrToken,
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicate).toBe(true);
    expect(sheetRows).toHaveLength(1);

    // Stats before verification: totalCollectedAmount MUST be 0 (verified records only)
    const statsBefore = await owner.get('/api/payments/stats');
    expect(statsBefore.body.stats.totalSubmissions).toBe(1);
    expect(statsBefore.body.stats.pendingVerificationCount).toBe(1);
    expect(statsBefore.body.stats.totalCollectedAmount).toBe(0);

    // Manual verification -> PAID updates DB, Sheet cell, and collected amount
    const markPaid = await owner
      .patch(`/api/payments/submissions/${submitRes.body.submissionId}/status`)
      .send({ paymentStatus: 'PAID' });
    expect(markPaid.status).toBe(200);
    expect(updatedStatusCell).toBe('Paid');

    const statsAfter = await owner.get('/api/payments/stats');
    expect(statsAfter.body.stats.verifiedPaidCount).toBe(1);
    expect(statsAfter.body.stats.totalCollectedAmount).toBe(150);
  });

  it('keeps payment record in MongoDB even if Google Sheets fails and allows retry', async () => {
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({
      fullName: 'Owner',
      email: 'owner@venue.com',
      password: 'Password1234',
      businessName: 'Venue One',
      businessCategory: 'OTHER',
    });

    let failSheets = true;
    googleSheets.setModuleSheetsAdapter({
      appendRow: async () => {
        if (failSheets) throw new Error('Google Sheets temporary 503');
        return { alreadyPresent: false };
      },
      updateCellByUniqueId: async () => true,
      validateSpreadsheet: async (_b: string, id: string) => ({
        spreadsheetId: id,
        title: 'Sheet',
        url: null,
        sheets: ['Entry Payments'],
        sheetReady: true,
      }),
    });

    const cfgRes = await owner.put('/api/payments/config').send({
      enabled: true,
      upiId: 'venue@upi',
      spreadsheetIdOrUrl: '1AbCDefGhIjKlMnOpQrStUvWxYz',
    });

    const sub = await request(app)
      .post(`/api/public/payments/${cfgRes.body.config.publicSlug}/submit`)
      .send({ customerName: 'Test Guest', mobileNumber: '9123456789' });
    expect(sub.status).toBe(201);
    expect(sub.body.syncStatus).toBe('FAILED');
    expect(sub.body.upiIntentUrl).toContain('upi://pay?');

    const sub2 = await request(app)
      .post(`/api/public/payments/${cfgRes.body.config.publicSlug}/submit`)
      .send({ customerName: 'Second Guest', mobileNumber: '9123456780' });
    expect(sub2.status).toBe(201);
    expect(sub2.body.syncStatus).toBe('FAILED');

    failSheets = false;
    const retry = await owner.post(`/api/payments/submissions/${sub.body.submissionId}/retry-sync`);
    expect(retry.status).toBe(200);
    expect(retry.body.syncStatus).toBe('SYNCED');

    const bulkSync = await owner.post('/api/payments/sync-unsynced');
    expect(bulkSync.status).toBe(200);
    expect(bulkSync.body.synced).toBe(1);
  });

  it('verifies Meta WhatsApp webhook, validates X-Hub-Signature-256, prevents duplicate events, and syncs leads to Google Sheets', async () => {
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({
      fullName: 'Maya Nair',
      email: 'maya@spicegarden.com',
      password: 'Password1234',
      businessName: 'Spice Garden',
      businessCategory: 'RESTAURANT',
    });

    const leadRows: Array<{ headers: string[]; row: unknown[] }> = [];
    googleSheets.setModuleSheetsAdapter({
      appendRow: async (input: any) => {
        leadRows.push({ headers: input.headers, row: input.rowValues });
        return { alreadyPresent: false };
      },
      updateCellByUniqueId: async () => true,
      validateSpreadsheet: async (_b: string, id: string) => ({
        spreadsheetId: id,
        title: 'WA Leads',
        url: null,
        sheets: ['WhatsApp Leads'],
        sheetReady: true,
      }),
    });

    const waCfg = await owner.put('/api/whatsapp/config').send({
      enabled: true,
      whatsappNumber: '+919876543210',
      defaultMessage: 'Hello, I visited Spice Garden and would like to connect.',
      phoneNumberId: '998877665544',
      spreadsheetIdOrUrl: '1WaSheetIdExample9999',
      sheetName: 'WhatsApp Leads',
    });
    expect(waCfg.status).toBe(200);
    expect(waCfg.body.config.waMeUrl).toContain('https://wa.me/919876543210');
    expect(waCfg.body.config.qrTargetUrl).toBe(waCfg.body.config.waMeUrl);

    // Webhook GET verification
    const badVerify = await request(app).get(
      '/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345',
    );
    expect(badVerify.status).toBe(403);

    const okVerify = await request(app).get(
      `/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN}&hub.challenge=challenge_ok`,
    );
    expect(okVerify.status).toBe(200);
    expect(okVerify.text).toBe('challenge_ok');

    // Webhook POST payload
    const webhookPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-1',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: '998877665544' },
                contacts: [{ profile: { name: 'Karan Mehta' }, wa_id: '919900112233' }],
                messages: [
                  {
                    from: '919900112233',
                    id: 'wamid.HBgMOTE5OTAwMTEyMjMzFQIAERgSM0E=',
                    timestamp: '1796198400',
                    type: 'text',
                    text: { body: 'Hello, I visited Spice Garden and would like to connect.' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const raw = JSON.stringify(webhookPayload);
    const validSig =
      'sha256=' +
      crypto.createHmac('sha256', envMod.env.WHATSAPP_APP_SECRET).update(raw).digest('hex');

    // Forged signature rejected
    const badSig = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=deadbeef')
      .send(raw);
    expect(badSig.status).toBe(403);

    // Valid signature accepted & synced
    const okWebhook = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', validSig)
      .send(raw);
    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.processed).toBe(1);

    expect(leadRows).toHaveLength(1);
    expect(leadRows[0]!.headers).toEqual([
      'Customer Name',
      'WhatsApp Number / WhatsApp ID',
      'Incoming Message',
      'Message Date',
      'Message Time',
      'Message ID',
      'Lead Source',
    ]);
    expect(leadRows[0]!.row[0]).toBe('Karan Mehta');
    expect(leadRows[0]!.row[1]).toBe('+919900112233');

    // Duplicate webhook event is ignored cleanly
    const dupWebhook = await request(app)
      .post('/api/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', validSig)
      .send(raw);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.duplicates).toBe(1);
    expect(leadRows).toHaveLength(1);

    const leadsRes = await owner.get('/api/whatsapp/leads');
    expect(leadsRes.body.items).toHaveLength(1);

    // Multi-tenant isolation check: a second business cannot see Spice Garden's payment or WhatsApp records
    const otherOwner = request.agent(app);
    await otherOwner.post('/api/auth/register').send({
      fullName: 'Other',
      email: 'other@hotel.com',
      password: 'Password1234',
      businessName: 'Other Hotel',
      businessCategory: 'HOTEL',
    });
    const otherLeads = await otherOwner.get('/api/whatsapp/leads');
    expect(otherLeads.body.items).toHaveLength(0);
    const otherPayStats = await otherOwner.get('/api/payments/stats');
    expect(otherPayStats.body.stats.totalSubmissions).toBe(0);

    expect(await WhatsAppLead.countDocuments()).toBe(1);
    expect(await PaymentSubmission.countDocuments()).toBe(0);
  });

  it('supports per-tenant SaaS WhatsApp Cloud credentials without global env vars', async () => {
    const savedGlobalSecret = envMod.env.WHATSAPP_APP_SECRET;
    const savedGlobalToken = envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    envMod.env.WHATSAPP_APP_SECRET = '';
    envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = '';

    try {
      const tenantA = request.agent(app);
      await tenantA.post('/api/auth/register').send({
        fullName: 'Hotel Alpha',
        email: 'alpha@resort.com',
        password: 'Password1234',
        businessName: 'Alpha Resort',
        businessCategory: 'HOTEL',
      });

      const cfgRes = await tenantA.put('/api/whatsapp/config').send({
        enabled: true,
        whatsappNumber: '+919111122223',
        defaultMessage: 'Hi Alpha Resort',
        phoneNumberId: 'alpha-phone-id-1',
        webhookVerifyToken: 'alpha-verify-token-99',
        appSecret: 'alpha-app-secret-xyz',
        accessToken: 'EAAG-alpha-permanent-token',
      });
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.body.config.encryptedAppSecret).toBeUndefined();
      expect(cfgRes.body.config.encryptedAccessToken).toBeUndefined();
      expect(cfgRes.body.config.cloudIntegration.appSecretConfigured).toBe(true);
      expect(cfgRes.body.config.cloudIntegration.appSecretHint).toBe('-xyz');
      expect(cfgRes.body.config.cloudIntegration.accessTokenConfigured).toBe(true);

      const slug = cfgRes.body.config.publicSlug;
      expect(cfgRes.body.config.webhookUrl).toContain(`/api/webhooks/whatsapp/${slug}`);

      // Tenant GET verification works without global env vars
      const badGet = await request(app).get(
        `/api/webhooks/whatsapp/${slug}?hub.mode=subscribe&hub.verify_token=wrong-token&hub.challenge=abc`,
      );
      expect(badGet.status).toBe(403);

      const okGet = await request(app).get(
        `/api/webhooks/whatsapp/${slug}?hub.mode=subscribe&hub.verify_token=alpha-verify-token-99&hub.challenge=alpha_ok`,
      );
      expect(okGet.status).toBe(200);
      expect(okGet.text).toBe('alpha_ok');

      const payload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba-alpha',
            changes: [
              {
                field: 'messages',
                value: {
                  messaging_product: 'whatsapp',
                  metadata: { phone_number_id: 'alpha-phone-id-1' },
                  contacts: [{ profile: { name: 'Guest One' }, wa_id: '919222233334' }],
                  messages: [
                    {
                      from: '919222233334',
                      id: 'wamid.ALPHA_MSG_1',
                      timestamp: '1796198500',
                      type: 'text',
                      text: { body: 'Hi Alpha Resort' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
      const raw = JSON.stringify(payload);
      const wrongSig =
        'sha256=' + crypto.createHmac('sha256', 'wrong-secret').update(raw).digest('hex');
      const goodSig =
        'sha256=' +
        crypto.createHmac('sha256', 'alpha-app-secret-xyz').update(raw).digest('hex');

      const rejected = await request(app)
        .post(`/api/webhooks/whatsapp/${slug}`)
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', wrongSig)
        .send(raw);
      expect(rejected.status).toBe(403);

      const accepted = await request(app)
        .post(`/api/webhooks/whatsapp/${slug}`)
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', goodSig)
        .send(raw);
      expect(accepted.status).toBe(200);
      expect(accepted.body.processed).toBe(1);

      const leads = await tenantA.get('/api/whatsapp/leads');
      expect(leads.body.items).toHaveLength(1);
      expect(leads.body.items[0].customerName).toBe('Guest One');
    } finally {
      envMod.env.WHATSAPP_APP_SECRET = savedGlobalSecret;
      envMod.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = savedGlobalToken;
    }
  });
});
