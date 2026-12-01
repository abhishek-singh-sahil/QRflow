import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startTestDatabase, resetDatabaseData, stopTestDatabase } from './helpers/testDb.js';
import {
  GoogleIntegration,
  SpreadsheetConnection,
  Submission,
  SyncJob,
  parseObjectId,
} from '../src/models/index.js';

let app: any;
let syncWorker: any;
let googleCrypto: any;

beforeAll(async () => {
  await startTestDatabase();
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
  syncWorker = await import('../src/jobs/syncWorker.js');
  googleCrypto = await import('../src/utils/crypto.js');
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  syncWorker.setSheetsAppendAdapter(null);
  await resetDatabaseData();
});

describe('Public Submissions, Validation, File Security & Sheets Outbox Sync (MongoDB)', () => {
  it('validates public submissions strictly, prevents XSS/bots/duplicates, and tracks location QR', async () => {
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({
      fullName: 'Chef Marco',
      email: 'marco@trattoria.com',
      password: 'Password1234',
      businessName: 'Trattoria Marco',
      businessCategory: 'RESTAURANT',
    });

    const formRes = await owner.post('/api/forms').send({
      title: 'Table Dining Feedback',
      template: 'RESTAURANT_FEEDBACK',
    });
    const formId = formRes.body.form.id;
    const publicId = formRes.body.form.publicId;

    expect((await request(app).get(`/api/public/forms/${publicId}`)).status).toBe(400);

    await owner.post(`/api/forms/${formId}/publish`);

    const locRes = await owner.post('/api/locations/batch').send({
      prefix: 'Table',
      startNumber: 1,
      endNumber: 2,
      padLength: 2,
      locationType: 'TABLE',
      formIdForQr: formId,
    });
    expect(locRes.status).toBe(201);
    expect(locRes.body.locations).toHaveLength(2);

    const qrOverview = await owner.get(`/api/forms/${formId}/qr`);
    const table01Qr = qrOverview.body.qrCodes.find((q: any) => q.locationLabel === 'Table 01');
    expect(table01Qr).toBeDefined();
    expect(table01Qr.pngDataUrl).toContain('data:image/png;base64');

    const publicGet = await request(app).get(
      `/api/public/forms/${publicId}?qr=${encodeURIComponent(table01Qr.token)}`,
    );
    expect(publicGet.status).toBe(200);
    expect(publicGet.body.form.locationLabel).toBe('Table 01');

    const badExtra = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .send({
        answers: {
          food_rating: 5,
          service_rating: 5,
          cleanliness_rating: 5,
          evil_extra_field: 'hacked',
        },
      });
    expect(badExtra.status).toBe(400);

    const badXss = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .send({
        answers: {
          food_rating: 5,
          service_rating: 5,
          cleanliness_rating: 5,
          suggestions: '<script>alert(1)</script>',
        },
      });
    expect(badXss.status).toBe(400);

    const botRes = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .send({
        _hp_field: 'bot-filled-this',
        answers: { food_rating: 5, service_rating: 5, cleanliness_rating: 5 },
      });
    expect(botRes.status).toBe(400);

    const idemKey = 'idem-table01-request-12345';
    const validRes = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .set('X-Idempotency-Key', idemKey)
      .send({
        qrToken: table01Qr.token,
        answers: {
          table_number: 'Table 01',
          guest_name: 'Priya Sharma',
          food_rating: 5,
          service_rating: 4,
          cleanliness_rating: 5,
          suggestions: 'Loved the risotto!',
        },
      });
    expect(validRes.status).toBe(201);
    expect(validRes.body.duplicate).toBe(false);

    const dupRes = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .set('X-Idempotency-Key', idemKey)
      .send({
        qrToken: table01Qr.token,
        answers: {
          food_rating: 5,
          service_rating: 4,
          cleanliness_rating: 5,
        },
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicate).toBe(true);
    expect(dupRes.body.submissionId).toBe(validRes.body.submissionId);

    const subs = await owner.get('/api/submissions?search=risotto');
    expect(subs.body.items).toHaveLength(1);
    expect(subs.body.items[0].locationLabel).toBe('Table 01');
  });

  it('persists submission in MongoDB even if Google Sheets is down, retries with backoff, and syncs idempotently', async () => {
    const owner = request.agent(app);
    const reg = await owner.post('/api/auth/register').send({
      fullName: 'Manager',
      email: 'mgr@resort.com',
      password: 'Password1234',
      businessName: 'Cedar Resort',
      businessCategory: 'RESORT',
    });
    const businessId = reg.body.activeBusiness.id;

    const formRes = await owner.post('/api/forms').send({
      title: 'Guest Review',
      template: 'CAFE_REVIEW',
    });
    const formId = formRes.body.form.id;
    const publicId = formRes.body.form.publicId;
    await owner.post(`/api/forms/${formId}/publish`);

    const integration = await GoogleIntegration.create({
      businessId: parseObjectId(businessId),
      googleAccountEmail: 'sheets@resort.com',
      encryptedAccessToken: googleCrypto.encryptSecret('mock-access-token'),
      encryptedRefreshToken: googleCrypto.encryptSecret('mock-refresh-token'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
      status: 'CONNECTED',
    });

    await SpreadsheetConnection.create({
      businessId: parseObjectId(businessId),
      formId: parseObjectId(formId),
      googleIntegrationId: integration._id,
      spreadsheetId: 'sheet-123',
      spreadsheetTitle: 'Cedar Guest Log',
      sheetName: 'Submissions',
      isActive: true,
    });

    let attempt = 0;
    const appendedRows: string[] = [];
    syncWorker.setSheetsAppendAdapter(async (input: any) => {
      attempt++;
      if (attempt === 1) {
        throw new Error('503 network temporary outage');
      }
      appendedRows.push(input.submissionId);
      return { alreadyPresent: false };
    });

    const subRes = await request(app)
      .post(`/api/public/forms/${publicId}/submit`)
      .send({
        answers: {
          beverage_rating: 5,
          visit_again: true,
          comments: 'Great espresso',
        },
      });
    expect(subRes.status).toBe(201);

    await syncWorker.processDueSyncJobs();
    const afterFailSub = await Submission.findById(subRes.body.submissionId);
    const afterFailJob = await SyncJob.findOne({ submissionId: subRes.body.submissionId });
    expect(afterFailSub?.syncStatus).toBe('FAILED');
    expect(afterFailJob?.status).toBe('FAILED');
    expect(afterFailJob?.retryCount).toBe(1);
    expect(afterFailJob?.errorCategory).toBe('NETWORK_ERROR');

    const retryRes = await owner.post(`/api/submissions/${subRes.body.submissionId}/retry-sync`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.synced).toBe(true);
    expect(appendedRows).toEqual([subRes.body.submissionId]);

    const afterSuccessSub = await Submission.findById(subRes.body.submissionId);
    const afterSuccessJob = await SyncJob.findOne({ submissionId: subRes.body.submissionId });
    expect(afterSuccessSub?.syncStatus).toBe('SYNCED');
    expect(afterSuccessJob?.status).toBe('SYNCED');
  });

  it('rejects disguised executable/HTML file uploads via magic byte verification and accepts valid PNG', async () => {
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({
      fullName: 'Owner',
      email: 'owner@cafe.com',
      password: 'Password1234',
      businessName: 'Cafe Sol',
      businessCategory: 'CAFE',
    });
    const formRes = await owner.post('/api/forms').send({
      title: 'Photo Feedback',
      template: 'CAFE_REVIEW',
    });
    const formId = formRes.body.form.id;
    const publicId = formRes.body.form.publicId;
    await owner.post(`/api/forms/${formId}/publish`);

    const fakePng = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const badUpload = await request(app)
      .post(`/api/public/forms/${publicId}/upload`)
      .attach('file', fakePng, { filename: 'evil.png', contentType: 'image/png' });
    expect(badUpload.status).toBe(400);

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const okUpload = await request(app)
      .post(`/api/public/forms/${publicId}/upload`)
      .attach('file', validPng, { filename: 'receipt.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.attachment.storedName).toMatch(/\.png$/);
  });
});
