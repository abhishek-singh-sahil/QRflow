import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startTestDatabase, resetDatabaseData, stopTestDatabase } from './helpers/testDb.js';
import { User } from '../src/models/index.js';

let app: any;
let emailService: any;

beforeAll(async () => {
  await startTestDatabase();
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
  emailService = await import('../src/services/emailService.js');
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await resetDatabaseData();
  emailService.clearCapturedTestEmails();
});

describe('Authentication, Sessions & Account Security (MongoDB)', () => {
  const validUser = {
    fullName: 'Elena Vance',
    email: 'elena@grandhotel.com',
    password: 'StrongPassword123',
    businessName: 'The Grand Horizon Hotel',
    businessCategory: 'HOTEL',
  };

  it('registers an owner, hashes password with Argon2id, sends verification email, and sets HttpOnly cookies', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(validUser.email);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.activeBusiness.name).toBe(validUser.businessName);
    expect(res.body.activeBusiness.id).toMatch(/^[0-9a-f]{24}$/);

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.includes('qrflow_access=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.includes('qrflow_refresh=') && c.includes('HttpOnly'))).toBe(true);

    const dbUser = await User.findOne({ email: validUser.email });
    expect(dbUser?.passwordHash.startsWith('$argon2id$')).toBe(true);

    const emails = emailService.getCapturedTestEmails();
    expect(emails).toHaveLength(1);
    const verifyToken = emails[0].meta.verificationToken;

    const verifyRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);

    const reuseRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken });
    expect(reuseRes.status).toBe(400);
  });

  it('rotates refresh tokens and revokes all sessions on refresh token reuse', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);

    const cookiesBefore = (
      await agent.post('/api/auth/login').send({
        email: validUser.email,
        password: validUser.password,
      })
    ).headers['set-cookie'] as unknown as string[];

    const oldRefreshCookie = cookiesBefore.find((c) => c.startsWith('qrflow_refresh='));
    expect(oldRefreshCookie).toBeDefined();

    const refreshRes = await agent.post('/api/auth/refresh');
    expect(refreshRes.status).toBe(200);

    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', oldRefreshCookie!);
    expect(replayRes.status).toBe(401);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(401);
  });

  it('locks account after 5 failed login attempts', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    for (let i = 0; i < 4; i++) {
      const fail = await request(app).post('/api/auth/login').send({
        email: validUser.email,
        password: 'WrongPassword1',
      });
      expect(fail.status).toBe(401);
    }

    const fifth = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'WrongPassword1',
    });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe('ACCOUNT_LOCKED');

    const lockedAttempt = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(lockedAttempt.status).toBe(429);
  });

  it('supports single-use password reset and invalidates existing sessions', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    emailService.clearCapturedTestEmails();

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: validUser.email });
    expect(forgotRes.status).toBe(200);

    const emails = emailService.getCapturedTestEmails();
    expect(emails).toHaveLength(1);
    const resetToken = emails[0].meta.resetToken;

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewStrongPassword999',
    });
    expect(resetRes.status).toBe(200);

    const oldMe = await agent.get('/api/auth/me');
    expect(oldMe.status).toBe(401);

    const loginNew = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'NewStrongPassword999',
    });
    expect(loginNew.status).toBe(200);
  });

  it('supports Google OAuth sign-up and sign-in with workspace provisioning', async () => {
    const authService = await import('../src/services/authService.js');
    const envMod = await import('../src/config/env.js');
    const prevGoogleClientId = envMod.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = envMod.env.GOOGLE_CLIENT_SECRET;
    const prevGoogleCfg = envMod.env.googleConfigured;
    envMod.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
    envMod.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
    envMod.env.googleConfigured = true;

    authService.setGoogleAuthCodeExchanger(async () => ({
      googleId: 'google-sub-123456',
      email: 'google.owner@resort.com',
      emailVerified: true,
      fullName: 'Meera Nair',
    }));

    try {
      const agent = request.agent(app);
      const startRes = await agent.get('/api/auth/google?mode=json');
      expect(startRes.status).toBe(200);
      expect(startRes.body.authUrl).toContain('accounts.google.com');

      const authUrl = new URL(startRes.body.authUrl);
      const state = authUrl.searchParams.get('state')!;
      expect(state).toBeTruthy();

      const cbRes = await agent.get(
        `/api/auth/google/callback?code=mock-auth-code&state=${encodeURIComponent(state)}`,
      );
      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toContain('/login?googleCode=');

      const cbUrl = new URL(cbRes.headers.location);
      const exchangeCode = cbUrl.searchParams.get('googleCode')!;
      expect(exchangeCode).toBeTruthy();

      const exchangeRes = await agent
        .post('/api/auth/google/exchange')
        .send({ code: exchangeCode });
      expect(exchangeRes.status).toBe(200);
      expect(exchangeRes.body.user.email).toBe('google.owner@resort.com');

      const meRes = await agent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('google.owner@resort.com');
      expect(meRes.body.user.emailVerified).toBe(true);
      expect(meRes.body.activeBusiness.name).toBe("Meera's Workspace");
    } finally {
      authService.setGoogleAuthCodeExchanger(null);
      envMod.env.GOOGLE_CLIENT_ID = prevGoogleClientId;
      envMod.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
      envMod.env.googleConfigured = prevGoogleCfg;
    }
  });
});
