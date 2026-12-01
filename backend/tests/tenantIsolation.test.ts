import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startTestDatabase, resetDatabaseData, stopTestDatabase } from './helpers/testDb.js';

let app: any;

beforeAll(async () => {
  await startTestDatabase();
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await resetDatabaseData();
});

describe('Multi-Tenant Isolation & RBAC (MongoDB)', () => {
  it('strictly isolates forms, locations, QR codes, and submissions between businesses', async () => {
    const agentA = request.agent(app);
    const agentB = request.agent(app);

    await agentA.post('/api/auth/register').send({
      fullName: 'Owner A',
      email: 'ownera@bistro.com',
      password: 'PasswordA123',
      businessName: 'Bistro Alpha',
      businessCategory: 'RESTAURANT',
    });
    const regB = await agentB.post('/api/auth/register').send({
      fullName: 'Owner B',
      email: 'ownerb@hotel.com',
      password: 'PasswordB123',
      businessName: 'Hotel Beta',
      businessCategory: 'HOTEL',
    });

    const businessBId = regB.body.activeBusiness.id;

    const formResB = await agentB.post('/api/forms').send({
      title: 'Hotel Beta Guest Feedback',
      template: 'HOTEL_GUEST',
    });
    expect(formResB.status).toBe(201);
    const formBId = formResB.body.form.id;
    const formBPublicId = formResB.body.form.publicId;

    await agentB.post(`/api/forms/${formBId}/publish`);

    const subRes = await request(app)
      .post(`/api/public/forms/${formBPublicId}/submit`)
      .send({
        answers: {
          room_number: '101',
          checkin_rating: 5,
          room_cleanliness: 5,
          staff_behavior: 5,
          overall_experience: 5,
        },
      });
    expect(subRes.status).toBe(201);
    const submissionBId = subRes.body.submissionId;

    // Cross-tenant IDOR checks
    expect((await agentA.get(`/api/forms/${formBId}`)).status).toBe(404);
    expect((await agentA.put(`/api/forms/${formBId}`).send({ title: 'Hacked' })).status).toBe(404);
    expect((await agentA.delete(`/api/forms/${formBId}`)).status).toBe(404);
    expect((await agentA.get(`/api/forms/${formBId}/qr`)).status).toBe(404);

    // Invalid ObjectId validation
    expect((await agentA.get('/api/forms/not-a-valid-objectid')).status).toBe(400);

    // Spoofing X-Business-Id header rejected
    const spoofRes = await agentA.get('/api/forms').set('X-Business-Id', businessBId);
    expect(spoofRes.status).toBe(403);

    // Submissions isolated
    const listA = await agentA.get('/api/submissions');
    expect(listA.status).toBe(200);
    expect(listA.body.items).toHaveLength(0);

    const detailA = await agentA.get(`/api/submissions/${submissionBId}`);
    expect(detailA.status).toBe(404);
  });

  it('enforces OWNER vs STAFF role permissions on sensitive endpoints', async () => {
    const ownerAgent = request.agent(app);
    await ownerAgent.post('/api/auth/register').send({
      fullName: 'Owner',
      email: 'owner@resort.com',
      password: 'Password1234',
      businessName: 'Palm Resort',
      businessCategory: 'RESORT',
    });

    const formRes = await ownerAgent.post('/api/forms').send({
      title: 'Poolside Feedback',
      template: 'CAFE_REVIEW',
    });
    const formId = formRes.body.form.id;

    const addStaff = await ownerAgent.post('/api/auth/team').send({
      fullName: 'Front Desk Staff',
      email: 'staff@resort.com',
      password: 'StaffPassword123',
      role: 'STAFF',
    });
    expect(addStaff.status).toBe(201);

    const staffAgent = request.agent(app);
    await staffAgent.post('/api/auth/login').send({
      email: 'staff@resort.com',
      password: 'StaffPassword123',
    });

    expect((await staffAgent.get('/api/forms')).status).toBe(200);
    expect((await staffAgent.delete(`/api/forms/${formId}`)).status).toBe(403);
    expect(
      (await staffAgent.put('/api/auth/business').send({ name: 'Hijacked Name' })).status,
    ).toBe(403);
  });
});
